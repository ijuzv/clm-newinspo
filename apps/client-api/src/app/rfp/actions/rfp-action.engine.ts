import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import type { Prisma } from '@clm/client-database';
import { SUBMISSION_APPROVAL_STATUS } from '@clm/workflow';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { createActionTiming } from '../../common/action-timing.js';
import { ActorPermissionsService } from '../../common/actor-permissions.service.js';
import { PROFILE_DELEGATION, ROLE_CODES } from '../../common/constants.js';
import {
  computeCompleteStepAccess,
  loadAdminDelegatorBuckets,
  resolveDelegationAccess,
} from '../../delegation/delegation.access.js';
import { buildDelegationContext } from '../../delegation/delegation.resolver.js';
import { FORM_ACTIONS } from '../../form-actions/constants/actions.js';
import { parsePerformFormActionBody } from '../../form-actions/dto/parse-body.js';
import type { PerformFormActionResponseDto } from '../../form-actions/dto/perform-form-action.dto.js';
import { TenantNotificationService } from '@clm/notification-tenant';
import {
  assertActionRequirements,
  assertNoPriorSubsetVote,
  assertSlotAvailable,
  type ActionActorBucket,
  type LoadedActionContext,
  type PendingApprovalSnapshot,
} from '../../form-actions/form-action-engine/validators/common.validation.js';
import type { ApprovalForDelegation } from '../../delegation/delegation.types.js';
import type { ApprovalRowForAccess } from '../../form-detail/tab-access/tab-access.js';
import { runRfpApproveSegment } from './segments/rfp-approve.segment.js';
import { runRfpCompleteStepSegment } from './segments/rfp-complete-step.segment.js';
import { runRfpReferBackSegment } from './segments/rfp-refer-back.segment.js';
import { runRfpRejectSegment } from './segments/rfp-reject.segment.js';
import { assertRfpCommonActionAccess } from './rfp-common.validation.js';
import { RFP_STATUS } from '../rfp-status.js';
import { RfpScheduleSync } from '../rfp-schedule-sync.js';
import {
  notifyRfpPendingAfterApproval,
  notifyRfpReferBack,
  notifyRfpRejected,
} from '../rfp-workflow-mail.js';
import { notifyRfpPublished } from '../rfp-published-mail.js';

const SYSTEM_USER_ID = '019f5ebf-45e2-7b54-baa6-ebbee44e6e59';

@Injectable()
export class RfpActionEngine {
  constructor(
    private readonly db: PrismaService,
    private readonly actorPermissions: ActorPermissionsService,
    private readonly rfpScheduleSync: RfpScheduleSync,
    private readonly tenantNotifications: TenantNotificationService,
  ) {}

  async dispatch(
    rawBody: Record<string, unknown>,
    session: UserSession,
  ): Promise<PerformFormActionResponseDto> {
    const timing = createActionTiming({
      domain: 'rfp',
      action: 'unknown',
      entityId: 'unknown',
    });
    let ok = false;
    let errorName: string | undefined;
    try {
      timing.mark('check_user');
      const body = parsePerformFormActionBody(rawBody);
      timing.setMeta({ action: body.action, entityId: body.formId });
      const actor = await this.resolveActorBucket(session);
      const { isAdmin: permAdmin } =
        await this.actorPermissions.resolveForProfile(actor.profileId);
      actor.isAdmin = actor.isAdmin || permAdmin;

      timing.mark('load_data');
      const result = await this.db.$transaction(async (tx) => {
        const rfp = await tx.rfpSubmissions.findFirst({
          where: { id: body.formId },
          select: {
            id: true,
            rfpStatus: true,
            isActive: true,
            createdBy: true,
            department: true,
            isWorkflowApprovalMapped: true,
          },
        });
        if (!rfp) {
          throw new NotFoundException('RFP submission not found');
        }

        if (!rfp.isWorkflowApprovalMapped) {
          throw new ConflictException(
            'Workflow is not mapped for this RFP; approve, reject, and refer-back are disabled',
          );
        }

        const form = {
          id: rfp.id,
          status: rfp.rfpStatus ?? '',
          isActive: rfp.isActive ?? true,
          createdBy: rfp.createdBy,
          departmentId: rfp.department,
        };

        if (body.action === FORM_ACTIONS.COMPLETE_STEP) {
          timing.mark('check_rules');
          const canCompleteStep = await this.resolveCanCompleteStep(tx, {
            form,
            actor,
          });
          timing.mark('save_action');
          return runRfpCompleteStepSegment(tx, {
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
            rfpSubmissionId: body.formId,
            isProposalEvaluation: false,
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
            'No pending workflow level found for this RFP',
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
          submissionId: rfp.id,
          rfpSubmissionId: rfp.id,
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
              approval: {
                ...approval,
                rfpSubmissionId: rfp.id,
              },
              delegationEnabled: true,
              requestorManagers,
            })
          : null;

        const delegationAccess = resolveDelegationAccess({
          approval,
          actor,
          requestorManagers,
          delegationEnabled,
          ctx: delegationCtx,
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
        assertRfpCommonActionAccess(ctx);
        await assertNoPriorSubsetVote(tx, ctx);
        await assertSlotAvailable(tx, ctx);
        assertActionRequirements(body.action, approval, body);

        timing.mark('save_action');
        let segmentResult;
        if (body.action === FORM_ACTIONS.APPROVE) {
          segmentResult = await runRfpApproveSegment(tx, ctx, body);
        } else if (body.action === FORM_ACTIONS.REJECT) {
          segmentResult = await runRfpRejectSegment(tx, ctx, body);
        } else if (body.action === FORM_ACTIONS.REFER_BACK) {
          segmentResult = await runRfpReferBackSegment(tx, ctx, body);
        } else {
          throw new ConflictException(`Unsupported RFP action: ${body.action}`);
        }

        return { ...segmentResult, currentApprovalId: approval.id };
      });

      const mailDeps = {
        db: this.db,
        tenantNotifications: this.tenantNotifications,
      };

      if (result.formStatus === RFP_STATUS.PUBLISHED) {
        timing.mark('update_schedules');
        await this.rfpScheduleSync.afterPublished(body.formId);
        timing.mark('send_published_email');
        await notifyRfpPublished(mailDeps, { rfpId: body.formId });
      } else if (result.formStatus === RFP_STATUS.REJECTED) {
        timing.mark('update_schedules');
        await this.rfpScheduleSync.afterRejected(body.formId);
      }

      if (body.action === FORM_ACTIONS.REJECT) {
        timing.mark('send_rejected_email');
        await notifyRfpRejected(mailDeps, {
          rfpId: body.formId,
          actorProfileId: actor.profileId,
          comments: body.comments,
          actedApprovalId: result.currentApprovalId,
        });
      } else if (body.action === FORM_ACTIONS.REFER_BACK) {
        timing.mark('send_refer_back_email');
        await notifyRfpReferBack(mailDeps, {
          rfpId: body.formId,
          actorProfileId: actor.profileId,
          comments: body.comments,
          actedApprovalId: result.currentApprovalId,
        });
      } else if (body.action === FORM_ACTIONS.APPROVE) {
        timing.mark('send_next_approver_email');
        await notifyRfpPendingAfterApproval(mailDeps, {
          rfpId: body.formId,
          actedApprovalId: result.currentApprovalId,
          formStatus: result.formStatus,
          levelCompleted: result.levelCompleted,
        });
      }

      await this.rfpScheduleSync.afterApprovalPending(body.formId);

      ok = true;
      return {
        ok: true,
        action: body.action,
        formId: body.formId,
        formStatus: result.formStatus,
        currentApprovalId: result.currentApprovalId,
        levelStatus: result.levelStatus,
        levelCompleted: result.levelCompleted,
        message: result.message,
        subsetId: 'subsetId' in result ? (result.subsetId ?? null) : null,
      };
    } catch (e) {
      errorName = e instanceof Error ? e.name : 'Error';
      throw e;
    } finally {
      timing.finish({ ok, error: errorName });
    }
  }

  private async resolveActorBucket(
    session: UserSession,
  ): Promise<ActionActorBucket> {
    const profileId = await this.resolveActorId(session);
    const mappings = await this.db.userMapping.findMany({
      where: { userId: profileId, isActive: true },
      select: {
        roleId: true,
        departmentId: true,
        role: { select: { code: true } },
      },
    });
    const isAdmin = mappings.some((m) => m.role.code === ROLE_CODES.ADMIN);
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
    const requestorManagers = await this.loadRequestorManagers(
      tx,
      form.createdBy,
    );
    const liveLevels = await tx.submissionApprovals.findMany({
      where: {
        rfpSubmissionId: form.id,
        isProposalEvaluation: false,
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
    if (!approvalRow) return actor.isAdmin;

    const delegationEnabled =
      approvalRow.workflowLevels?.delegationApproval ?? false;
    const currentPending: ApprovalForDelegation & ApprovalRowForAccess = {
      id: approvalRow.id,
      submissionId: form.id,
      rfpSubmissionId: form.id,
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
      groupApprovalResolution: approvalRow.groupApprovalResolution,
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
      isAdmin: actor.isAdmin,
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
