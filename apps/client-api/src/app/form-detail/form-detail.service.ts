import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import {
  FORM_SUBMISSION_STATUS,
  SUBMISSION_APPROVAL_STATUS,
} from '@clm/workflow';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { ActorPermissionsService } from '../common/actor-permissions.service.js';
import { PROFILE_DELEGATION, ROLE_CODES } from '../common/constants.js';
import { getRequestActorStore } from '../common/request-actor-store.js';
import {
  computeCompleteStepAccess,
  effectiveDelegationCanAct,
  findLowestPendingApprovalRow,
  findPendingApprovalForActorWithDelegation,
  hasActorExhaustedDelegationSlots,
  loadAdminDelegatorBuckets,
  resolveDelegationAccess,
} from '../delegation/delegation.access.js';
import { buildDelegationContext } from '../delegation/delegation.resolver.js';
import { resolveActorSlots } from '../delegation/delegation.resolver.js';
import type { DelegationContext } from '../delegation/delegation.types.js';
import { isCounterpartySignTypeOffline } from '../common/counterparty-sign.constants.js';
import {
  isCounterpartyRetriggerEligible,
  parseFinalLite,
} from '../form-actions/counterparty-retrigger.eligibility.js';
import { promoteSubmissionToContractRepository } from '../contract-management/promote-submission-to-contract-repository.js';
import { tryPresignedDownloadUrl, presignDownloadUrlsByFileKey } from '../common/s3-presign.helper.js';
import { registerSignedUploadFromFileKey } from '../form-submissions/file-attachments.helper.js';
import {
  CONTRACT_DETAIL_TAB_TYPES,
  isContractDetailTabType,
  type ContractDetailTabType,
} from './constants/tab-types.js';
import type { ConfirmSignedDocumentRequestDto } from './dto/confirm-signed-document.request.dto.js';
import type { ConfirmSignedDocumentResponseDto } from './dto/confirm-signed-document.request.dto.js';
import type {
  FormDetailForAiSummary,
  FormDetailResponseDto,
} from './dto/index.js';
import { DetailPermissionValidationEngine } from './engines/detail-permission-validation.engine.js';
import {
  hasActorSubsetVote,
  hasPeerSubsetEsignInProgress,
  isGroupQuorumMode,
} from '../form-actions/form-action-engine/segments/group-resolution.js';
import {
  buildDetailActions,
  mapWorkflowLevelStatus,
  type PendingApprovalOptions,
} from './mappers/actions.builder.js';
import { loadSubmissionActivityHistory } from './load-submission-activity.js';
import {
  responseRowToValue,
  toDisplayValue,
} from './mappers/response-value.mapper.js';
import { FORM_RESPONSE_VALUE_SELECT } from './mappers/response-row.select.js';
import { ENTITY_LOOKUP_TYPES } from '../form-submissions/form-submissions.value.mapper.js';
import {
  assertTabRecordAccess,
  actorApprovedAnyLevel,
  type ActorBucket,
} from './tab-access/tab-access.js';
import { EsignRecoveryService } from '../form-actions/esign-recovery/esign-recovery.service.js';
import {
  ContractAiSummaryService,
  type PendingApproverWait,
} from './contract-ai-summary.service.js';
import { mapRfpOverviewForContract } from './map-rfp-overview.js';
import { isActorEsignInitiator } from '../form-actions/esign-recovery/stuck-esign.js';
import { WorkflowNotificationService } from '../workflow-notifications/workflow-notification.service.js';
import { ScheduledJobsService } from '../scheduled-jobs/scheduled-jobs.service.js';

const SYSTEM_USER_ID = '019f5ebf-45e2-7b54-baa6-ebbee44e6e59';
const HEADER_TYPES = new Set(['header', 'banner', 'heading']);

type DetailActorCtx = ActorBucket & {
  requestorManagers?: {
    primaryManagerId: string | null;
    secondaryManagerId: string | null;
  } | null;
  ctxByApprovalId?: Map<string, DelegationContext>;
  delegationEnabledByApprovalId?: Map<string, boolean>;
  esignStuckSnapshot?: Awaited<
    ReturnType<EsignRecoveryService['loadStuckSnapshot']>
  >;
  completeStepAllowed?: boolean;
};

/** Approvals + scalars needed for tab access + live actions (cache hit path). */
type SubmissionLiveShell = {
  id: string;
  status: string;
  updatedAt: Date;
  createdBy: string | null;
  departmentId: string | null;
  msaAttachmentId: string | null;
  msaGeneratedAttachmentId: string | null;
  counterPartySignRequired: boolean | null;
  counterpartySignType: string | null;
  counterpartySignStatus: string | null;
  createdByProfile: {
    primaryManagerId: string | null;
    secondaryManagerId: string | null;
  } | null;
  submissionApprovals: Array<{
    id: string;
    roleId: string | null;
    userId: string | null;
    delegateUserId: string | null;
    departmentId: string | null;
    approvalStatus: string;
    isReportingManager: boolean;
    esignEnabled: boolean;
    esignInitiatedAt: Date | null;
    esignCompletedAt: Date | null;
    levelOrder: number;
    witnessEsignEnabled: boolean | null;
    approveCommentsRequired: boolean | null;
    approveQuestionairePopup: boolean | null;
    approveQuestionnaireFormTemplateId: string | null;
    rejectCommentsRequired: boolean | null;
    rejectQuestionnairePopup: boolean | null;
    rejectQuestionnaireFormTemplateId: string | null;
    referbackCommentsRequired: boolean | null;
    groupApprovalResolution: string | null;
    envelopeId: string | null;
    workflowLevelId: string;
    updatedAt: Date;
    roles: { name: string } | null;
    workflowLevels: {
      id: string;
      levelOrder: number;
      approverType: string;
      delegationApproval: boolean;
      roles: { name: string } | null;
    } | null;
  }>;
};

@Injectable()
export class FormDetailService {
  constructor(
    private readonly db: PrismaService,
    private readonly actorPermissions: ActorPermissionsService,
    private readonly permissionEngine: DetailPermissionValidationEngine,
    private readonly esignRecovery: EsignRecoveryService,
    private readonly workflowNotifications: WorkflowNotificationService,
    private readonly scheduledJobActionSync: ScheduledJobsService,
    private readonly contractAiSummary: ContractAiSummaryService,
  ) {}

  async getById(
    id: string,
    tabTypeRaw: string | undefined,
    session: UserSession,
  ): Promise<FormDetailResponseDto> {
    if (!isContractDetailTabType(tabTypeRaw)) {
      throw new BadRequestException(
        'tabType is required and must be a valid contract tab component code',
      );
    }
    const tabType = tabTypeRaw;

    const actor = await this.resolveActorBucket(session);
    const { permissions, isAdmin } =
      await this.actorPermissions.resolveForProfile(actor.profileId);

    await this.permissionEngine.assertTabPermission({
      profileId: actor.profileId,
      isAdmin: isAdmin || actor.isAdmin,
      permissionCodes: permissions,
      tabType,
    });

    const shell = await this.loadAccessShell(id);
    if (!shell) {
      throw new NotFoundException('Form submission not found');
    }

    const actorCtx = await this.prepareDetailActorCtx(
      shell,
      tabType,
      actor,
      isAdmin,
    );

    const submission = await this.loadSubmission(id);
    if (!submission) {
      throw new NotFoundException('Form submission not found');
    }

    return this.assembleResponse(submission, shell, tabType, actorCtx);
  }

  /**
   * My Request — after FE uploads signed PDF to S3, register attachment and
   * move form to executed (manual/offline counterparty path).
   */
  async confirmSignedDocument(
    id: string,
    body: ConfirmSignedDocumentRequestDto,
    session: UserSession,
  ): Promise<ConfirmSignedDocumentResponseDto> {
    const fileKey = body.fileKey?.trim();
    if (!fileKey) {
      throw new BadRequestException('fileKey is required');
    }
    if (
      body.contentType?.trim() &&
      body.contentType.trim() !== 'application/pdf'
    ) {
      throw new BadRequestException('Only PDF uploads are allowed');
    }

    const actor = await this.resolveActorBucket(session);
    const submission = await this.db.formSubmission.findFirst({
      where: { id, isActive: true },
      select: {
        id: true,
        status: true,
        createdBy: true,
        counterPartySignRequired: true,
        counterpartySignType: true,
      },
    });
    if (!submission) {
      throw new NotFoundException('Form submission not found');
    }
    if (submission.createdBy !== actor.profileId) {
      throw new ForbiddenException('Not your request');
    }
    if (submission.status !== FORM_SUBMISSION_STATUS.COMPLETED) {
      throw new ConflictException(
        `Form must be completed to confirm signed document (current: ${submission.status})`,
      );
    }
    if (!submission.counterPartySignRequired) {
      throw new ConflictException('Counterparty sign is not required');
    }
    if (!isCounterpartySignTypeOffline(submission.counterpartySignType ?? '')) {
      throw new ConflictException(
        'Signed document upload is only for manual (offline) counterparty sign',
      );
    }

    const now = new Date();
    const { attachmentId } = await this.db.$transaction(async (tx) => {
      const registered = await registerSignedUploadFromFileKey({
        prisma: tx,
        submissionId: id,
        fileKey,
        originalFileName: body.originalFileName,
        contentType: body.contentType,
        sizeBytes: body.sizeBytes,
        actorId: actor.profileId,
      });
      await tx.formSubmission.update({
        where: { id },
        data: {
          status: FORM_SUBMISSION_STATUS.EXECUTED,
          counterpartySignStatus: 'completed',
          counterpartySignCompletedAt: now,
          updatedBy: actor.profileId,
          updatedAt: now,
        },
      });
      return registered;
    });

    await this.workflowNotifications.notifyExecuted(id);
    const promoted = await promoteSubmissionToContractRepository(this.db, {
      submissionId: id,
      actorId: actor.profileId,
    });
    if (promoted?.created) {
      this.scheduledJobActionSync.afterContractPromoted(promoted.id);
    }

    return {
      ok: true,
      signedAttachmentId: attachmentId,
      status: FORM_SUBMISSION_STATUS.EXECUTED,
    };
  }

  // ---------------------------------------------------------------------------

  private async prepareDetailActorCtx(
    submission: SubmissionLiveShell,
    tabType: ContractDetailTabType,
    actor: ActorBucket,
    isAdmin: boolean,
  ): Promise<DetailActorCtx> {
    const requestorManagers = submission.createdByProfile
      ? {
          primaryManagerId: submission.createdByProfile.primaryManagerId,
          secondaryManagerId: submission.createdByProfile.secondaryManagerId,
        }
      : null;

    const approvalRows = submission.submissionApprovals.map((a) => ({
      id: a.id,
      roleId: a.roleId,
      userId: a.userId,
      delegateUserId: a.delegateUserId,
      departmentId: a.departmentId,
      approvalStatus: a.approvalStatus,
      isReportingManager: a.isReportingManager,
      esignEnabled: a.esignEnabled,
      esignInitiatedAt: a.esignInitiatedAt,
      esignCompletedAt: a.esignCompletedAt,
      levelOrder: a.levelOrder,
      witnessEsignEnabled: a.witnessEsignEnabled,
      approveCommentsRequired: a.approveCommentsRequired,
      approveQuestionairePopup: a.approveQuestionairePopup,
      approveQuestionnaireFormTemplateId: a.approveQuestionnaireFormTemplateId,
      rejectCommentsRequired: a.rejectCommentsRequired,
      rejectQuestionnairePopup: a.rejectQuestionnairePopup,
      rejectQuestionnaireFormTemplateId: a.rejectQuestionnaireFormTemplateId,
      referbackCommentsRequired: a.referbackCommentsRequired,
      groupApprovalResolution: a.groupApprovalResolution,
      envelopeId: a.envelopeId,
      submissionId: submission.id,
      workflowLevelId: a.workflowLevelId,
      delegationEnabled: a.workflowLevels?.delegationApproval ?? false,
    }));

    const effectiveAdmin = isAdmin || actor.isAdmin;
    let actorHasSubsetApproval = false;
    const esignStuckSnapshot = await this.esignRecovery.loadStuckSnapshot(
      submission.id,
      submission.submissionApprovals.map((a) => ({
        id: a.id,
        submissionId: submission.id,
        workflowLevelId: a.workflowLevelId,
        levelOrder: a.levelOrder,
        userId: a.userId,
        delegateUserId: a.delegateUserId,
        approvalStatus: a.approvalStatus,
        esignInitiatedAt: a.esignInitiatedAt,
        esignCompletedAt: a.esignCompletedAt,
      })),
    );

    if (
      !effectiveAdmin &&
      (tabType === CONTRACT_DETAIL_TAB_TYPES.MY_APPROVED_LIST ||
        tabType === CONTRACT_DETAIL_TAB_TYPES.ESIGN_APPROVALS)
    ) {
      const subsetHit = await this.db.submissionApprovalsSubset.findFirst({
        where: {
          submissionId: submission.id,
          isActive: true,
          OR: [
            { userId: actor.profileId },
            { delegateUserId: actor.profileId },
          ],
          approvalStatus:
            tabType === CONTRACT_DETAIL_TAB_TYPES.ESIGN_APPROVALS
              ? {
                  in: [
                    SUBMISSION_APPROVAL_STATUS.APPROVED,
                    SUBMISSION_APPROVAL_STATUS.ESIGN_INITIATED,
                  ],
                }
              : SUBMISSION_APPROVAL_STATUS.APPROVED,
        },
        select: { id: true },
      });
      actorHasSubsetApproval = subsetHit != null;
    }

    const actorWithDelegate = {
      ...actor,
      isAdmin: effectiveAdmin,
      hasDelegateUserRole: actor.hasDelegateUserRole ?? false,
    };

    const actorHasEsignInvolvement =
      effectiveAdmin ||
      actorApprovedAnyLevel(approvalRows, actorWithDelegate) ||
      actorHasSubsetApproval ||
      esignStuckSnapshot.rows.some((row) =>
        isActorEsignInitiator(row, actor.profileId),
      );

    const { ctxByApprovalId, delegationEnabledByApprovalId } =
      await this.buildDelegationMaps(
        approvalRows.filter(
          (r) => r.approvalStatus === SUBMISSION_APPROVAL_STATUS.PENDING,
        ),
        requestorManagers,
      );

    const pendingInBucket =
      findPendingApprovalForActorWithDelegation(
        approvalRows,
        actorWithDelegate,
        requestorManagers,
        ctxByApprovalId,
      ) != null;

    const currentPending = findLowestPendingApprovalRow(approvalRows);
    const completeStepAccess = computeCompleteStepAccess({
      isAdmin: effectiveAdmin,
      hasDelegateUserRole: actorWithDelegate.hasDelegateUserRole ?? false,
      adminDelegatorIds: actor.adminDelegatorIds ?? [],
      adminBuckets: actor.adminDelegatorBuckets ?? [],
      currentPending,
      delegateActor: actorWithDelegate,
      requestorManagers,
      ctxByApprovalId,
    });

    assertTabRecordAccess({
      tabType,
      actor: actorWithDelegate,
      createdBy: submission.createdBy,
      submissionDepartmentId: submission.departmentId,
      formStatus: submission.status,
      approvals: approvalRows,
      requestorManagers,
      actorHasSubsetApproval,
      hasStuckEsign: esignStuckSnapshot.stuck,
      actorHasEsignInvolvement,
      pendingApprovalInBucket: pendingInBucket,
      delegateAdminTabBypass: completeStepAccess.delegateAdminTabBypass,
    });

    return {
      ...actorWithDelegate,
      requestorManagers,
      ctxByApprovalId,
      delegationEnabledByApprovalId,
      esignStuckSnapshot,
      completeStepAllowed: completeStepAccess.completeStepAllowed,
    };
  }

  private async resolveActorBucket(session: UserSession): Promise<ActorBucket> {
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
    const roleIds = [...new Set(mappings.map((m) => m.roleId))];

    const store = getRequestActorStore();
    if (store) {
      store.profileId = profileId;
      store.mappingSnapshot = { roleIds, isAdmin };
    }

    const hasDelegateUserRole = mappings.some(
      (m) => m.role.code === PROFILE_DELEGATION.roleCode,
    );

    const adminDelegatorBuckets = hasDelegateUserRole
      ? await loadAdminDelegatorBuckets(this.db, profileId)
      : [];

    return {
      profileId,
      isAdmin,
      roleIds,
      departmentIds: [...new Set(mappings.map((m) => m.departmentId))],
      hasDelegateUserRole,
      adminDelegatorIds: adminDelegatorBuckets.map((b) => b.profileId),
      adminDelegatorBuckets,
    };
  }

  private async resolveActorId(session: UserSession): Promise<string> {
    const store = getRequestActorStore();
    if (store?.profileId) return store.profileId;

    const email = session.user.email?.trim();
    if (email) {
      const profile = await this.db.userProfile.findFirst({
        where: { email, isActive: true },
        select: { id: true },
      });
      if (profile) {
        if (store) store.profileId = profile.id;
        return profile.id;
      }
    }
    return SYSTEM_USER_ID;
  }

  /** Scalars + active approvals for the existing record-access check. No template or responses. */
  private async loadAccessShell(id: string): Promise<SubmissionLiveShell | null> {
    return this.db.formSubmission.findFirst({
      where: { id, isActive: true },
      select: {
        id: true,
        status: true,
        updatedAt: true,
        createdBy: true,
        departmentId: true,
        msaAttachmentId: true,
        msaGeneratedAttachmentId: true,
        counterPartySignRequired: true,
        counterpartySignType: true,
        counterpartySignStatus: true,
        createdByProfile: {
          select: {
            primaryManagerId: true,
            secondaryManagerId: true,
          },
        },
        submissionApprovals: {
          where: { isActive: true },
          select: {
            id: true,
            roleId: true,
            userId: true,
            delegateUserId: true,
            departmentId: true,
            approvalStatus: true,
            isReportingManager: true,
            esignEnabled: true,
            esignInitiatedAt: true,
            esignCompletedAt: true,
            levelOrder: true,
            witnessEsignEnabled: true,
            approveCommentsRequired: true,
            approveQuestionairePopup: true,
            approveQuestionnaireFormTemplateId: true,
            rejectCommentsRequired: true,
            rejectQuestionnairePopup: true,
            rejectQuestionnaireFormTemplateId: true,
            referbackCommentsRequired: true,
            groupApprovalResolution: true,
            envelopeId: true,
            workflowLevelId: true,
            updatedAt: true,
            roles: { select: { name: true } },
            workflowLevels: {
              select: {
                id: true,
                levelOrder: true,
                approverType: true,
                delegationApproval: true,
                roles: { select: { name: true } },
              },
            },
          },
        },
      },
    });
  }

  private async loadSubmission(id: string) {
    return this.db.formSubmission.findFirst({
      where: { id, isActive: true },
      include: {
        vendor: {
          select: { organisationName: true, organisationCode: true },
        },
        createdByProfile: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            primaryManagerId: true,
            secondaryManagerId: true,
          },
        },
        updatedByProfile: {
          select: { firstName: true, lastName: true },
        },
        formTemplate: {
          select: {
            id: true,
            title: true,
            formCode: true,
            fields: {
              where: { isActive: true },
              orderBy: { sortOrder: 'asc' },
              select: {
                id: true,
                type: true,
                label: true,
                fieldKey: true,
                subtitle: true,
                bannerVariant: true,
                inputOptions: {
                  where: { isActive: true },
                  select: { id: true, optionValue: true },
                },
              },
            },
          },
        },
        // Value columns only — DTO maps to details; skip audit / valueAttachmentId.
        responses: {
          select: FORM_RESPONSE_VALUE_SELECT,
        },
      },
    });
  }

  private async buildLiveActions(
    submission: SubmissionLiveShell,
    tabType: ContractDetailTabType,
    actor: DetailActorCtx,
  ): Promise<FormDetailResponseDto['actions']> {
    const approvalsForActions = submission.submissionApprovals.map((a) => ({
      id: a.id,
      roleId: a.roleId,
      userId: a.userId,
      delegateUserId: a.delegateUserId,
      departmentId: a.departmentId,
      approvalStatus: a.approvalStatus,
      isReportingManager: a.isReportingManager,
      esignEnabled: a.esignEnabled,
      esignInitiatedAt: a.esignInitiatedAt,
      esignCompletedAt: a.esignCompletedAt,
      levelOrder: a.levelOrder,
      setupLevelOrder: a.workflowLevels?.levelOrder ?? null,
      witnessEsignEnabled: a.witnessEsignEnabled,
      approveCommentsRequired: a.approveCommentsRequired,
      approveQuestionairePopup: a.approveQuestionairePopup,
      approveQuestionnaireFormTemplateId: a.approveQuestionnaireFormTemplateId,
      rejectCommentsRequired: a.rejectCommentsRequired,
      rejectQuestionnairePopup: a.rejectQuestionnairePopup,
      rejectQuestionnaireFormTemplateId: a.rejectQuestionnaireFormTemplateId,
      referbackCommentsRequired: a.referbackCommentsRequired,
      groupApprovalResolution: a.groupApprovalResolution,
      envelopeId: a.envelopeId,
      submissionId: submission.id,
      workflowLevelId: a.workflowLevelId,
      delegationEnabled: a.workflowLevels?.delegationApproval ?? false,
    }));

    const ctxByApprovalId =
      actor.ctxByApprovalId ??
      (
        await this.buildDelegationMaps(
          approvalsForActions.filter(
            (r) => r.approvalStatus === SUBMISSION_APPROVAL_STATUS.PENDING,
          ),
          actor.requestorManagers ?? null,
        )
      ).ctxByApprovalId;

    const sortedApprovals = [...submission.submissionApprovals].sort(
      (a, b) => a.levelOrder - b.levelOrder,
    );

    let actorAlreadyVotedOnPendingLevel = false;
    let groupPeerEsignInProgress = false;
    let delegationCanActOverride: boolean | undefined;

    const pendingAccess = findPendingApprovalForActorWithDelegation(
      approvalsForActions,
      actor,
      actor.requestorManagers ?? null,
      ctxByApprovalId,
    );

    const pendingForActor = (
      pendingAccess
        ? approvalsForActions.find((a) => a.id === pendingAccess.id)
        : actor.completeStepAllowed
          ? approvalsForActions
              .filter(
                (r) => r.approvalStatus === SUBMISSION_APPROVAL_STATUS.PENDING,
              )
              .sort((a, b) => (a.levelOrder ?? 0) - (b.levelOrder ?? 0))[0]
          : undefined
    ) as PendingApprovalOptions | undefined;

    if (pendingForActor) {
      const delegationEnabled = pendingForActor.delegationEnabled ?? false;
      const delegationCtx = delegationEnabled
        ? (ctxByApprovalId.get(pendingForActor.id) ?? null)
        : null;

      if (delegationEnabled && delegationCtx) {
        actorAlreadyVotedOnPendingLevel = hasActorExhaustedDelegationSlots(
          delegationCtx,
          actor,
        );

        if (
          pendingForActor.esignEnabled &&
          isGroupQuorumMode(pendingForActor.groupApprovalResolution) &&
          !actorAlreadyVotedOnPendingLevel
        ) {
          const actorSlots = resolveActorSlots(delegationCtx, actor);
          groupPeerEsignInProgress = await hasPeerSubsetEsignInProgress(
            this.db,
            {
              submissionId: submission.id,
              workflowLevelId: pendingForActor.workflowLevelId!,
              actorSlotOwnerIds: actorSlots,
            },
          );
        }

        const access = resolveDelegationAccess({
          approval: pendingForActor,
          actor: {
            profileId: actor.profileId,
            roleIds: actor.roleIds,
            departmentIds: actor.departmentIds,
            hasDelegateUserRole: actor.hasDelegateUserRole ?? false,
          },
          requestorManagers: actor.requestorManagers ?? null,
          delegationEnabled: true,
          ctx: delegationCtx,
          groupPeerEsignInProgress,
        });
        delegationCanActOverride = effectiveDelegationCanAct(
          access,
          actor.isAdmin,
        );
      } else if (
        isGroupQuorumMode(pendingForActor.groupApprovalResolution)
      ) {
        const pendingRow = sortedApprovals.find(
          (a) => a.id === pendingForActor.id,
        );
        if (pendingRow) {
          actorAlreadyVotedOnPendingLevel = await hasActorSubsetVote(this.db, {
            submissionId: submission.id,
            workflowLevelId: pendingRow.workflowLevelId,
            userId: actor.profileId,
          });
          if (
            pendingForActor.esignEnabled &&
            !actorAlreadyVotedOnPendingLevel
          ) {
            groupPeerEsignInProgress = await hasPeerSubsetEsignInProgress(
              this.db,
              {
                submissionId: submission.id,
                workflowLevelId: pendingRow.workflowLevelId,
                actorSlotOwnerIds: [actor.profileId],
              },
            );
          }
        }
      }
    }

    const signatureRun =
      tabType === CONTRACT_DETAIL_TAB_TYPES.MY_REQUEST
        ? await this.db.contractSignatures.findFirst({
            where: { workflowRunId: submission.id, isCurrent: true },
            select: { overallStatus: true, finalCountersignature: true },
          })
        : null;
    const counterPartyRetrigger =
      tabType === CONTRACT_DETAIL_TAB_TYPES.MY_REQUEST &&
      isCounterpartyRetriggerEligible({
        actorProfileId: actor.profileId,
        formCreatedBy: submission.createdBy,
        formStatus: submission.status,
        counterPartySignRequired: !!submission.counterPartySignRequired,
        counterpartySignType: submission.counterpartySignType,
        counterpartySignStatus: submission.counterpartySignStatus,
        signatureOverallStatus: signatureRun?.overallStatus,
        final: parseFinalLite(signatureRun?.finalCountersignature),
      });

    return buildDetailActions({
      tabType,
      formStatus: submission.status,
      actor,
      approvals: approvalsForActions as PendingApprovalOptions[],
      requestorManagers: actor.requestorManagers ?? null,
      actorAlreadyVotedOnPendingLevel,
      groupPeerEsignInProgress,
      delegationCanActOverride,
      ctxByApprovalId: actor.ctxByApprovalId,
      msaAttachmentId: submission.msaAttachmentId,
      msaGeneratedAttachmentId: submission.msaGeneratedAttachmentId,
      counterPartySignRequired:
        submission.counterPartySignRequired ?? undefined,
      counterpartySignType: submission.counterpartySignType,
      counterPartyRetrigger,
      esignStuckSnapshot: actor.esignStuckSnapshot,
      completeStepAllowed: actor.completeStepAllowed,
    });
  }

  private async assembleResponse(
    submission: NonNullable<Awaited<ReturnType<typeof this.loadSubmission>>>,
    shell: SubmissionLiveShell,
    tabType: ContractDetailTabType,
    actor: DetailActorCtx,
  ): Promise<FormDetailResponseDto> {
    const fields = submission.formTemplate.fields;
    const fieldById = new Map(fields.map((f) => [f.id, f]));
    const optionLabelById = new Map(
      fields.flatMap((f) =>
        f.inputOptions.map((o) => [o.id, o.optionValue] as const),
      ),
    );

    const [lookupNameByFieldId, dept] = await Promise.all([
      this.resolveLookupNames(fields, submission.responses),
      submission.departmentId
        ? this.db.department.findFirst({
            where: { id: submission.departmentId, isActive: true },
            select: { name: true, code: true },
          })
        : Promise.resolve(null),
    ]);

    const details = submission.responses
      .map((r) => {
        const field = fieldById.get(r.fieldId);
        if (!field || (field.type && HEADER_TYPES.has(field.type))) return null;
        const lookupName = lookupNameByFieldId.get(r.fieldId);
        if (lookupName) {
          return {
            fieldKey: field.fieldKey?.trim() || field.id,
            label: field.label,
            type: field.type,
            value: lookupName,
            displayValue: lookupName,
          };
        }
        const value = responseRowToValue({
          ...r,
          optionLabel: r.optionValueRef
            ? (optionLabelById.get(r.optionValueRef) ?? null)
            : null,
        });
        return {
          fieldKey: field.fieldKey?.trim() || field.id,
          label: field.label,
          type: field.type,
          value,
          displayValue: toDisplayValue(value),
        };
      })
      .filter((x): x is NonNullable<typeof x> => x != null);

    const headerFields = fields
      .filter((f) => f.type && HEADER_TYPES.has(f.type))
      .map((f) => ({
        id: f.id,
        type: f.type === 'heading' ? 'header' : (f.type as string),
        label: f.label,
        subtitle: f.subtitle,
        bannerVariant: f.bannerVariant,
      }));

    const requestor = submission.createdByProfile;
    const summaryDates = {
      contractStartDate: submission.contractStartDate
        ? submission.contractStartDate.toISOString().slice(0, 10)
        : null,
      contractEndDate: submission.contractEndDate
        ? submission.contractEndDate.toISOString().slice(0, 10)
        : null,
      contractValue:
        submission.budgetValue != null
          ? `${submission.budgetCurrency ?? ''} ${submission.budgetValue}`.trim()
          : null,
    };

    const sortedApprovals = [...shell.submissionApprovals].sort(
      (a, b) => a.levelOrder - b.levelOrder,
    );

    const actions = await this.buildLiveActions(shell, tabType, actor);

    const workflowPreview =
      sortedApprovals.length > 0
        ? {
            id: submission.id,
            name: submission.formTemplate.title,
            levels: sortedApprovals.map((a) => ({
              id: a.workflowLevelId,
              levelOrder: a.levelOrder,
              setupLevelOrder: a.workflowLevels?.levelOrder ?? 0,
              roleName: a.workflowLevels?.roles?.name ?? a.roles?.name ?? null,
              approverType: a.workflowLevels?.approverType ?? '',
              status: mapWorkflowLevelStatus(a.approvalStatus),
            })),
          }
        : null;

    const approvalIds = sortedApprovals.map((a) => a.id);
    const [
      activity,
      msaDocumentUrl,
      signedDocumentUrl,
      files,
      rfpOverview,
      questionnaireRows,
    ] = await Promise.all([
      this.loadActivitySafe(submission.id),
      this.resolveMsaDownloadUrl(submission),
      this.resolveSignedDownloadUrl(submission),
      this.loadAttachmentFiles(submission.id),
      this.loadRfpOverview(submission.rfpSubmissionId),
      approvalIds.length
        ? this.db.submissionQuestionnaires.findMany({
            where: {
              isActive: true,
              submissionApprovalId: { in: approvalIds },
            },
            select: {
              submissionApprovalId: true,
              formTemplateId: true,
              optionValueRef: true,
              valueText: true,
              valueNum: true,
              valueBool: true,
              valueDate: true,
              valueTs: true,
              dateFrom: true,
              dateTo: true,
              dialCode: true,
              phoneNumber: true,
              currencyCode: true,
              formFields: {
                select: { fieldKey: true, label: true, type: true },
              },
              formFieldInputOptions: { select: { optionValue: true } },
            },
          })
        : Promise.resolve([]),
    ]);

    const questionnaires = groupDetailQuestionnaires(
      sortedApprovals,
      questionnaireRows,
    );

    const detail = {
      id: submission.id,
      formTemplateId: submission.formTemplateId,
      vendorId: submission.vendorId,
      status: submission.status,
      isActive: submission.isActive,
      createdAt: submission.createdAt.toISOString(),
      updatedAt: submission.updatedAt.toISOString(),
      createdBy: profileDisplayName(submission.createdByProfile),
      updatedBy: profileDisplayName(submission.updatedByProfile),
      reference: submission.formSubmissionsCode?.trim() || submission.id,
      title:
        submission.contractName?.trim() || submission.formTemplate.title,
      formTemplateTitle: submission.formTemplate.title,
      summary: {
        requestorName: requestor
          ? `${requestor.firstName} ${requestor.lastName}`.trim()
          : null,
        requestorEmail: requestor?.email ?? null,
        departmentName: dept?.name ?? null,
        departmentCode: dept?.code ?? null,
        vendorName: submission.vendor?.organisationName ?? null,
        vendorCode: submission.vendor?.organisationCode ?? null,
        ...summaryDates,
      },
      details,
      headerFields,
      attachments: {
        msaDocumentUrl,
        signedDocumentUrl,
        files,
      },
      activity,
      questionnaires,
      workflowPreview,
      actions,
      rfpSubmissionId: submission.rfpSubmissionId,
      rfpOverview,
    };

    const pendingWait = pendingApproverWaitFromApprovals(sortedApprovals);

    return {
      ...detail,
      aiSummary: await this.summarizeSafe(detail, pendingWait),
    };
  }

  private async loadRfpOverview(rfpSubmissionId: string | null | undefined) {
    if (!rfpSubmissionId) return null;
    const row = await this.db.rfpSubmissions.findFirst({
      where: { id: rfpSubmissionId },
      select: {
        id: true,
        rfpNumber: true,
        rfpName: true,
        rfpStatus: true,
        description: true,
        requesterName: true,
        maximumBudget: true,
        currency: true,
        submissionDeadline: true,
        departments: { select: { name: true, code: true } },
        rfpAwards: {
          select: {
            proposalSubmissions: {
              select: {
                organisations: {
                  select: {
                    organisationName: true,
                    organisationCode: true,
                  },
                },
              },
            },
          },
        },
      },
    });
    return row ? mapRfpOverviewForContract(row) : null;
  }

  private async resolveMsaDownloadUrl(submission: {
    id: string;
    msaAttachmentId: string | null;
    msaGeneratedAttachmentId: string | null;
  }): Promise<string | null> {
    const preferredId =
      submission.msaGeneratedAttachmentId ?? submission.msaAttachmentId;
    if (preferredId) {
      const byId = await this.db.fileAttachments.findFirst({
        where: { id: preferredId, isActive: true },
        select: { fileKey: true },
      });
      const url = await tryPresignedDownloadUrl(byId?.fileKey);
      if (url) return url;
    }

    const msaRow = await this.db.fileAttachments.findFirst({
      where: {
        sourceType: 'form_submission',
        sourceId: submission.id,
        isActive: true,
        kind: { in: ['msa_generated', 'msa'] },
      },
      orderBy: { createdAt: 'desc' },
      select: { fileKey: true },
    });
    return tryPresignedDownloadUrl(msaRow?.fileKey);
  }

  private async buildDelegationMaps(
    pendingRows: Array<{
      id: string;
      submissionId: string;
      workflowLevelId: string;
      roleId: string | null;
      departmentId: string | null;
      userId: string | null;
      delegateUserId: string | null;
      approvalStatus: string;
      isReportingManager?: boolean;
      groupApprovalResolution: string | null;
      delegationEnabled: boolean;
    }>,
    requestorManagers: {
      primaryManagerId: string | null;
      secondaryManagerId: string | null;
    } | null,
  ): Promise<{
    ctxByApprovalId: Map<string, DelegationContext>;
    delegationEnabledByApprovalId: Map<string, boolean>;
  }> {
    const ctxByApprovalId = new Map<string, DelegationContext>();
    const delegationEnabledByApprovalId = new Map<string, boolean>();

    await Promise.all(
      pendingRows.map(async (row) => {
        delegationEnabledByApprovalId.set(row.id, row.delegationEnabled);
        if (!row.delegationEnabled) return;
        const ctx = await buildDelegationContext(this.db, {
          approval: row,
          delegationEnabled: true,
          requestorManagers,
        });
        ctxByApprovalId.set(row.id, ctx);
      }),
    );

    return { ctxByApprovalId, delegationEnabledByApprovalId };
  }

  private async resolveSignedDownloadUrl(submission: {
    signedAttachmentId: string | null;
  }): Promise<string | null> {
    if (!submission.signedAttachmentId) return null;
    const row = await this.db.fileAttachments.findFirst({
      where: { id: submission.signedAttachmentId, isActive: true },
      select: { fileKey: true },
    });
    return tryPresignedDownloadUrl(row?.fileKey);
  }

  private async loadAttachmentFiles(submissionId: string): Promise<
    Array<{
      id: string;
      kind: string;
      fieldKey: string | null;
      originalFileName: string | null;
      downloadUrl: string | null;
    }>
  > {
    const rows = await this.db.fileAttachments.findMany({
      where: {
        sourceType: 'form_submission',
        sourceId: submissionId,
        isActive: true,
      },
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        kind: true,
        fieldKey: true,
        fileKey: true,
        originalFileName: true,
      },
    });
    const urlByKey = await presignDownloadUrlsByFileKey(rows.map((r) => r.fileKey));
    return rows.map((row) => ({
      id: row.id,
      kind: row.kind,
      fieldKey: row.fieldKey,
      originalFileName: row.originalFileName,
      downloadUrl: urlByKey.get(row.fileKey.trim()) ?? null,
    }));
  }

  /** Lookup fieldId → display name; only queries tables for types present. */
  private async resolveLookupNames(
    fields: Array<{ id: string; type: string | null }>,
    responses: Array<{
      fieldId: string;
      lookupOptionRef?: string | null;
      valueText: string | null;
    }>,
  ): Promise<Map<string, string>> {
    const fieldById = new Map(fields.map((f) => [f.id, f]));
    const byType = new Map<string, string[]>();

    for (const row of responses) {
      const ref = row.lookupOptionRef?.trim();
      if (!ref) continue;
      const type = fieldById.get(row.fieldId)?.type ?? '';
      if (!ENTITY_LOOKUP_TYPES.has(type)) continue;
      const list = byType.get(type) ?? [];
      list.push(ref);
      byType.set(type, list);
    }

    if (byType.size === 0) return new Map();

    const departmentIds = [...new Set(byType.get('department') ?? [])];
    const roleIds = [...new Set(byType.get('role') ?? [])];
    const userIds = [...new Set(byType.get('user') ?? [])];
    const vendorIds = [...new Set(byType.get('vendor') ?? [])];

    const [departments, roles, users, vendors] = await Promise.all([
      departmentIds.length
        ? this.db.department.findMany({
            where: { id: { in: departmentIds } },
            select: { id: true, name: true },
          })
        : Promise.resolve([]),
      roleIds.length
        ? this.db.role.findMany({
            where: { id: { in: roleIds } },
            select: { id: true, name: true },
          })
        : Promise.resolve([]),
      userIds.length
        ? this.db.userProfile.findMany({
            where: { id: { in: userIds } },
            select: { id: true, firstName: true, lastName: true },
          })
        : Promise.resolve([]),
      vendorIds.length
        ? this.db.organisations.findMany({
            where: { id: { in: vendorIds } },
            select: { id: true, organisationName: true },
          })
        : Promise.resolve([]),
    ]);

    const nameById = new Map<string, string>();
    for (const r of departments) nameById.set(r.id, r.name);
    for (const r of roles) nameById.set(r.id, r.name);
    for (const r of users) {
      nameById.set(r.id, `${r.firstName} ${r.lastName}`.trim());
    }
    for (const r of vendors) nameById.set(r.id, r.organisationName);

    const out = new Map<string, string>();
    for (const row of responses) {
      const id = row.lookupOptionRef?.trim();
      if (!id) continue;
      const type = fieldById.get(row.fieldId)?.type ?? '';
      if (!ENTITY_LOOKUP_TYPES.has(type)) continue;
      const fallback = row.valueText?.trim() ?? '';
      const name = nameById.get(id)?.trim() || fallback;
      if (name) out.set(row.fieldId, name);
    }
    return out;
  }

  private async summarizeSafe(
    detail: FormDetailForAiSummary,
    pendingWait?: PendingApproverWait | null,
  ): Promise<FormDetailResponseDto['aiSummary']> {
    try {
      return await this.contractAiSummary.summarize(detail, { pendingWait });
    } catch (err) {
      console.error(
        `[form-detail] aiSummary failed submission=${detail.id}`,
        err,
      );
      return {
        purpose: '',
        attachmentBrief: '',
        findings: [],
        generatedAt: new Date().toISOString(),
        supportingDocuments: null,
        msaDocument: null,
      };
    }
  }

  private async loadActivitySafe(submissionId: string) {
    try {
      return await loadSubmissionActivityHistory(this.db, submissionId);
    } catch (err) {
      console.error(
        `[form-detail] activity history failed submission=${submissionId}`,
        err,
      );
      return [];
    }
  }
}

function profileDisplayName(
  profile: { firstName: string; lastName: string } | null | undefined,
): string | null {
  if (!profile) return null;
  const name = `${profile.firstName} ${profile.lastName}`.trim();
  return name || null;
}

/** Lowest pending approval wait — from already-loaded rows (no extra SELECT). */
function pendingApproverWaitFromApprovals(
  sortedApprovals: Array<{
    approvalStatus: string;
    updatedAt: Date;
    levelOrder: number;
    roles?: { name: string } | null;
    workflowLevels?: {
      approverType: string | null;
      roles?: { name: string } | null;
    } | null;
  }>,
): PendingApproverWait | null {
  const row = sortedApprovals.find(
    (a) => a.approvalStatus === SUBMISSION_APPROVAL_STATUS.PENDING,
  );
  if (!row) return null;
  const roleName =
    row.roles?.name?.trim() ||
    row.workflowLevels?.roles?.name?.trim() ||
    (row.workflowLevels?.approverType === 'reporting_manager'
      ? 'Reporting Manager'
      : `Level ${row.levelOrder}`);
  return {
    roleName,
    waitingMs: Date.now() - row.updatedAt.getTime(),
  };
}

/** Active questionnaire answers, grouped the same way the nested include was. */
function groupDetailQuestionnaires<
  T extends {
    submissionApprovalId: string;
    formTemplateId: string;
    optionValueRef: string | null;
    valueText: string | null;
    valueNum: number | null;
    valueBool: boolean | null;
    valueDate: Date | null;
    valueTs: Date | null;
    dateFrom: Date | null;
    dateTo: Date | null;
    dialCode: string | null;
    phoneNumber: string | null;
    currencyCode: string | null;
    formFields: {
      fieldKey: string | null;
      label: string | null;
      type: string | null;
    } | null;
    formFieldInputOptions: { optionValue: string } | null;
  },
>(
  sortedApprovals: Array<{
    id: string;
    approvalStatus: string;
    levelOrder: number;
    workflowLevels: { levelOrder: number } | null;
  }>,
  rows: T[],
) {
  const byApproval = new Map<string, T[]>();
  for (const row of rows) {
    const list = byApproval.get(row.submissionApprovalId) ?? [];
    list.push(row);
    byApproval.set(row.submissionApprovalId, list);
  }

  return sortedApprovals
    .filter((approval) => (byApproval.get(approval.id)?.length ?? 0) > 0)
    .flatMap((approval) => {
      const byTemplate = new Map<string, T[]>();
      for (const row of byApproval.get(approval.id) ?? []) {
        const list = byTemplate.get(row.formTemplateId) ?? [];
        list.push(row);
        byTemplate.set(row.formTemplateId, list);
      }
      return [...byTemplate.entries()].map(([formTemplateId, group]) => ({
        approvalId: approval.id,
        approvalStatus: approval.approvalStatus,
        levelOrder: approval.levelOrder,
        setupLevelOrder: approval.workflowLevels?.levelOrder ?? null,
        formTemplateId,
        fields: group.map((row) => {
          const value = responseRowToValue({
            ...row,
            optionLabel: row.formFieldInputOptions?.optionValue ?? null,
          });
          return {
            fieldKey: row.formFields?.fieldKey ?? null,
            label: row.formFields?.label ?? null,
            type: row.formFields?.type ?? null,
            value,
            displayValue: toDisplayValue(value),
          };
        }),
      }));
    });
}
