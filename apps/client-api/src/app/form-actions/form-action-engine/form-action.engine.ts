import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import type { Prisma } from '@clm/client-database';
import { FORM_SUBMISSION_STATUS, SUBMISSION_APPROVAL_STATUS } from '@clm/workflow';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { createActionTiming } from '../../common/action-timing.js';
import { PROFILE_DELEGATION, ROLE_CODES } from '../../common/constants.js';
import { runAfterResponse } from '../../common/run-after-response.js';
import {
  computeCompleteStepAccess,
  loadAdminDelegatorBuckets,
  resolveDelegationAccess,
} from '../../delegation/delegation.access.js';
import type { ApprovalForDelegation } from '../../delegation/delegation.types.js';
import type { ApprovalRowForAccess } from '../../form-detail/tab-access/tab-access.js';
import { buildDelegationContext } from '../../delegation/delegation.resolver.js';
import { resolveActorSlots } from '../../delegation/delegation.resolver.js';
import { EsignNestService } from '@clm/esign';
import { FORM_ACTIONS } from '../constants/actions.js';
import { parsePerformFormActionBody } from '../dto/parse-body.js';
import type { PerformFormActionResponseDto } from '../dto/perform-form-action.dto.js';
import { promoteSubmissionToContractRepository } from '../../contract-management/promote-submission-to-contract-repository.js';
import { EsignCallbackWorkflowService } from '../../esign/esign-callback-workflow.service.js';
import { WorkflowNotificationService } from '../../workflow-notifications/workflow-notification.service.js';
import { ScheduledJobsService } from '../../scheduled-jobs/scheduled-jobs.service.js';
import { initiateEsignAfterApprove } from '../initiate-esign-after-approve.js';
import { runCompleteStepSegment } from './segments/complete-step.segment.js';
import { runReferBackSegment } from './segments/refer-back.segment.js';
import { runRejectSegment } from './segments/reject.segment.js';
import { runApproveSegment } from './segments/approve.segment.js';
import {
  assertActionRequirements,
  assertCommonActionAccess,
  assertNoPeerSubsetEsignInProgress,
  assertNoPriorSubsetVote,
  assertSlotAvailable,
  type ActionActorBucket,
  type LoadedActionContext,
  type PendingApprovalSnapshot,
} from './validators/common.validation.js';
import {
  hasPeerSubsetEsignInProgress,
  isGroupQuorumMode,
} from './segments/group-resolution.js';
const SYSTEM_USER_ID = '019f5ebf-45e2-7b54-baa6-ebbee44e6e59';
@Injectable()
export class FormActionEngine {
  private readonly logger = new Logger(FormActionEngine.name);

  constructor(
    private readonly db: PrismaService,
    private readonly workflowNotifications: WorkflowNotificationService,
    private readonly docusealCallbackWorkflow: EsignCallbackWorkflowService,
    private readonly scheduledJobActionSync: ScheduledJobsService,
    private readonly esign: EsignNestService,
  ) {}
  async dispatch(
    rawBody: Record<string, unknown>,
    session: UserSession,
  ): Promise<PerformFormActionResponseDto> {
    const timing = createActionTiming({
      domain: 'contract',
      action: 'unknown',
      entityId: 'unknown',
    });
    let ok = false;
    let errorName: string | undefined;
    try {
      timing.mark('check_user');
      const body = parsePerformFormActionBody(rawBody);
      timing.setMeta({ action: body.action, entityId: body.formId });
      // isAdmin comes from userMapping role codes in resolveActorBucket — skip
      // resolveForProfile (second mapping query + full component list for admins).
      const actor = await this.resolveActorBucket(session);

      timing.mark('load_data');
      const result = await this.db.$transaction(async (tx) => {
        const form = await tx.formSubmission.findFirst({
          where: { id: body.formId },
          select: {
            id: true,
            status: true,
            isActive: true,
            createdBy: true,
            departmentId: true,
          },
        });
        if (!form) {
          throw new NotFoundException('Form submission not found');
        }
        if (body.action === FORM_ACTIONS.COMPLETE_STEP) {
          timing.mark('check_rules');
          const canCompleteStep = await this.resolveCanCompleteStep(tx, {
            form,
            actor,
          });
          timing.mark('save_action');
          return runCompleteStepSegment(tx, {
            form,
            actor,
            comments: body.comments,
            canCompleteStep,
          });
        }
        const requestorManagers = await this.loadRequestorManagers(
          tx,
          form.createdBy,
        );
        const allPending = await tx.submissionApprovals.findMany({
          where: {
            submissionId: body.formId,
            isActive: true,
            approvalStatus: SUBMISSION_APPROVAL_STATUS.PENDING,
          },
          include: {
            workflowLevels: {
              select: { levelOrder: true, delegationApproval: true },
            },
          },
        });
        allPending.sort(
          (a, b) =>
            (a.workflowLevels?.levelOrder ?? 0) -
            (b.workflowLevels?.levelOrder ?? 0),
        );
        const approvalRow = allPending[0];
        if (!approvalRow) {
          throw new ConflictException(
            'No pending workflow level found for this form',
          );
        }
        await tx.$queryRaw`
        SELECT id FROM workflow."submissionApprovals"
        WHERE id = ${approvalRow.id}::uuid
        FOR UPDATE
      `;
        const delegationEnabled =
          approvalRow.workflowLevels?.delegationApproval ?? false;
        const approval: PendingApprovalSnapshot = {
          id: approvalRow.id,
          submissionId: approvalRow.submissionId ?? form.id,
          workflowLevelId: approvalRow.workflowLevelId,
          roleId: approvalRow.roleId,
          userId: approvalRow.userId,
          delegateUserId: approvalRow.delegateUserId,
          departmentId: approvalRow.departmentId,
          approvalStatus: approvalRow.approvalStatus,
          isReportingManager: approvalRow.isReportingManager,
          esignEnabled: approvalRow.esignEnabled,
          esignInitiatedAt: approvalRow.esignInitiatedAt,
          esignCompletedAt: approvalRow.esignCompletedAt,
          comments: approvalRow.comments,
          approveCommentsRequired: approvalRow.approveCommentsRequired,
          approveQuestionairePopup: approvalRow.approveQuestionairePopup,
          approveQuestionnaireFormTemplateId:
            approvalRow.approveQuestionnaireFormTemplateId,
          rejectCommentsRequired: approvalRow.rejectCommentsRequired,
          rejectQuestionnairePopup: approvalRow.rejectQuestionnairePopup,
          rejectQuestionnaireFormTemplateId:
            approvalRow.rejectQuestionnaireFormTemplateId,
          referbackCommentsRequired: approvalRow.referbackCommentsRequired,
          groupApprovalResolution: approvalRow.groupApprovalResolution,
          isFinalApprover: approvalRow.isFinalApprover,
          witnessEsignEnabled: approvalRow.witnessEsignEnabled,
          witnessName: approvalRow.witnessName,
          witnessEmail: approvalRow.witnessEmail,
          levelOrder: approvalRow.workflowLevels?.levelOrder ?? null,
        };
        const delegationCtx = delegationEnabled
          ? await buildDelegationContext(tx, {
              approval,
              delegationEnabled: true,
              requestorManagers,
            })
          : null;
        let groupPeerEsignInProgress = false;
        if (
          delegationCtx &&
          isGroupQuorumMode(approval.groupApprovalResolution) &&
          approval.esignEnabled
        ) {
          const actorSlots = resolveActorSlots(delegationCtx, actor);
          groupPeerEsignInProgress = await hasPeerSubsetEsignInProgress(tx, {
            submissionId: form.id,
            workflowLevelId: approval.workflowLevelId,
            actorSlotOwnerIds: actorSlots,
          });
        }
        const delegationAccess = resolveDelegationAccess({
          approval,
          actor,
          requestorManagers,
          delegationEnabled,
          ctx: delegationCtx,
          groupPeerEsignInProgress,
        });
        const ctx: LoadedActionContext = {
          form,
          approval,
          actor,
          requestorManagers,
          delegationEnabled,
          delegationCtx,
          delegationAccess,
        };
        timing.mark('check_rules');
        assertCommonActionAccess(ctx);
        await assertNoPriorSubsetVote(tx, ctx);
        await assertNoPeerSubsetEsignInProgress(tx, ctx);
        await assertSlotAvailable(tx, ctx);
        assertActionRequirements(body.action, approval, body);
        timing.mark('save_action');
        let segmentResult;
        if (body.action === FORM_ACTIONS.APPROVE) {
          segmentResult = await runApproveSegment(tx, ctx, body);
        } else if (body.action === FORM_ACTIONS.REJECT) {
          segmentResult = await runRejectSegment(tx, ctx, body);
        } else if (body.action === FORM_ACTIONS.REFER_BACK) {
          segmentResult = await runReferBackSegment(tx, ctx, body);
        } else {
          throw new ConflictException(`Unsupported form action: ${body.action}`);
        }
        return {
          ...segmentResult,
          currentApprovalId: approval.id,
          pendingApproval: approval,
        };
      });

      let signUrl: string | null = null;
      if (
        body.action === FORM_ACTIONS.APPROVE &&
        'needsEsignInitiate' in result &&
        result.needsEsignInitiate &&
        'pendingApproval' in result
      ) {
        const subsetId =
          'esignLevelKey' in result && typeof result.esignLevelKey === 'string'
            ? result.esignLevelKey
            : 'subsetId' in result && typeof result.subsetId === 'string'
              ? result.subsetId
              : null;
        timing.mark('start_esign');
        signUrl = await initiateEsignAfterApprove({
          esign: this.esign,
          formId: body.formId,
          approval: result.pendingApproval,
          session,
          witnessName: body.witnessName,
          witnessEmail: body.witnessEmail,
          subsetId,
        });
      }

      const formStatus = result.formStatus;
      const formId = body.formId;
      if (formStatus === FORM_SUBMISSION_STATUS.COMPLETED) {
        // Awaited, not after-response: Lambda freezes once the response is sent,
        // so the DocuSign/DocuSeal envelope would never be created.
        timing.mark('start_final_signature');
        await this.docusealCallbackWorkflow
          .tryInitiateOnlineFinalCountersignature(formId)
          .catch((err) =>
            this.logger.error(
              `final countersignature start failed formId=${formId}`,
              err instanceof Error ? err.stack : String(err),
            ),
          );
      }

      // Emails are not needed for the HTTP response / signUrl popup.
      // Same step names as before — timed on after_response path (action_side_*).
      timing.mark('queue_side_effects');
      runAfterResponse(async () => {
        const side = createActionTiming({
          domain: 'contract',
          action: body.action,
          entityId: formId,
          path: 'after_response',
        });
        let sideOk = false;
        let sideError: string | undefined;
        try {
          side.mark('send_action_email');
          await this.workflowNotifications.notifyAfterFormAction({
            action: body.action,
            formId,
            actorId: actor.profileId,
            actedApprovalId: result.currentApprovalId,
            formStatus,
            levelCompleted: result.levelCompleted,
          });
          if (formStatus === FORM_SUBMISSION_STATUS.COMPLETED) {
            side.mark('send_completed_email');
            await this.workflowNotifications.notifyCompleted(formId);
          } else if (formStatus === FORM_SUBMISSION_STATUS.EXECUTED) {
            side.mark('send_executed_email');
            await this.workflowNotifications.notifyExecuted(formId);
          }
          sideOk = true;
        } catch (e) {
          sideError = e instanceof Error ? e.name : 'Error';
          throw e;
        } finally {
          side.finish({ ok: sideOk, error: sideError });
        }
      }, `form-action-side:${body.action}:${formId}`);

      if (formStatus === FORM_SUBMISSION_STATUS.EXECUTED) {
        timing.mark('move_to_contract_repo');
        const promoted = await promoteSubmissionToContractRepository(this.db, {
          submissionId: formId,
          actorId: actor.profileId,
        });
        if (promoted?.created) {
          timing.mark('update_schedules');
          this.scheduledJobActionSync.afterContractPromoted(promoted.id);
        }
      }

      timing.mark('update_schedules');
      this.scheduledJobActionSync.afterFormAction({
        action: body.action,
        formId,
        actedApprovalId: result.currentApprovalId,
        levelCompleted: result.levelCompleted,
      });

      ok = true;
      return {
        ok: true,
        action: body.action,
        formId,
        formStatus,
        currentApprovalId: result.currentApprovalId,
        levelStatus: result.levelStatus,
        levelCompleted: result.levelCompleted,
        message: result.message,
        subsetId: 'subsetId' in result ? (result.subsetId ?? null) : null,
        signUrl,
      };
    } catch (e) {
      errorName = e instanceof Error ? e.name : 'Error';
      throw e;
    } finally {
      timing.finish({ ok, error: errorName });
    }
  }


  private async resolveActorBucket(session: UserSession): Promise<ActionActorBucket> {
    const profileId = await this.resolveActorId(session);
    const mappings = await this.db.userMapping.findMany({
      where: { userId: profileId, isActive: true },
      select: {
        roleId: true,
        departmentId: true,
        role: { select: { code: true } },
      },
    });
    const isAdmin = mappings.some(
      (m) => m.role.code === ROLE_CODES.ADMIN,
    );
    const hasDelegateUserRole = mappings.some(
      (m) => m.role.code === PROFILE_DELEGATION.roleCode,
    );
    const adminDelegatorBuckets = hasDelegateUserRole
      ? await loadAdminDelegatorBuckets(this.db, profileId)
      : [];
    return {
      profileId,
      isAdmin,
      roleIds: [...new Set(mappings.map((m) => m.roleId))],
      departmentIds: [...new Set(mappings.map((m) => m.departmentId))],
      hasDelegateUserRole,
      adminDelegatorIds: adminDelegatorBuckets.map((b) => b.profileId),
      adminDelegatorBuckets,
    };
  }
  private async resolveCanCompleteStep(
    tx: Prisma.TransactionClient,
    input: {
      form: {
        id: string;
        createdBy: string | null;
      };
      actor: ActionActorBucket & {
        adminDelegatorIds?: string[];
        adminDelegatorBuckets?: Awaited<
          ReturnType<typeof loadAdminDelegatorBuckets>
        >;
      };
    },
  ): Promise<boolean> {
    const { form, actor } = input;
    const effectiveAdmin = actor.isAdmin;
    const requestorManagers = await this.loadRequestorManagers(
      tx,
      form.createdBy,
    );
    const liveLevels = await tx.submissionApprovals.findMany({
      where: {
        submissionId: form.id,
        isActive: true,
        approvalStatus: {
          in: [
            SUBMISSION_APPROVAL_STATUS.PENDING,
            SUBMISSION_APPROVAL_STATUS.ESIGN_INITIATED,
          ],
        },
      },
      include: {
        workflowLevels: {
          select: { delegationApproval: true },
        },
      },
    });
    liveLevels.sort((a, b) => a.levelOrder - b.levelOrder);
    const approvalRow = liveLevels[0];
    if (!approvalRow) return effectiveAdmin;
    const delegationEnabled =
      approvalRow.workflowLevels?.delegationApproval ?? false;
    const currentPending: ApprovalForDelegation & ApprovalRowForAccess = {
      id: approvalRow.id,
      submissionId: approvalRow.submissionId ?? form.id,
      workflowLevelId: approvalRow.workflowLevelId,
      roleId: approvalRow.roleId,
      userId: approvalRow.userId,
      delegateUserId: approvalRow.delegateUserId,
      departmentId: approvalRow.departmentId,
      approvalStatus: approvalRow.approvalStatus,
      isReportingManager: approvalRow.isReportingManager,
      groupApprovalResolution: approvalRow.groupApprovalResolution,
      esignEnabled: approvalRow.esignEnabled ?? false,
      esignInitiatedAt: approvalRow.esignInitiatedAt ?? null,
      esignCompletedAt: approvalRow.esignCompletedAt ?? null,
    };
    const ctxByApprovalId = new Map();
    if (delegationEnabled) {
      const ctx = await buildDelegationContext(tx, {
        approval: currentPending,
        delegationEnabled: true,
        requestorManagers,
      });
      ctxByApprovalId.set(approvalRow.id, ctx);
    }
    const adminBuckets =
      actor.adminDelegatorBuckets ??
      (actor.hasDelegateUserRole
        ? await loadAdminDelegatorBuckets(tx, actor.profileId)
        : []);
    const access = computeCompleteStepAccess({
      isAdmin: effectiveAdmin,
      hasDelegateUserRole: actor.hasDelegateUserRole ?? false,
      adminDelegatorIds:
        actor.adminDelegatorIds ?? adminBuckets.map((b) => b.profileId),
      adminBuckets,
      currentPending: {
        ...currentPending,
        delegationEnabled,
      },
      delegateActor: actor,
      requestorManagers,
      ctxByApprovalId,
    });
    return access.completeStepAllowed;
  }
  private async resolveActorId(session: UserSession): Promise<string> {
    const email = session.user.email?.trim();
    if (email) {
      const profile = await this.db.userProfile.findFirst({
        where: { email, isActive: true },
        select: { id: true },
      });
      if (profile) return profile.id;
    }
    return SYSTEM_USER_ID;
  }
  private async loadRequestorManagers(
    tx: Prisma.TransactionClient,
    requestorProfileId: string | null,
  ) {
    if (!requestorProfileId) {
      return { primaryManagerId: null, secondaryManagerId: null };
    }
    const profile = await tx.userProfile.findFirst({
      where: { id: requestorProfileId, isActive: true },
      select: { primaryManagerId: true, secondaryManagerId: true },
    });
    return {
      primaryManagerId: profile?.primaryManagerId ?? null,
      secondaryManagerId: profile?.secondaryManagerId ?? null,
    };
  }
}
