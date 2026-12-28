import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, PrismaService } from '@clm/client-database';

type rfp_status = Prisma.rfpSubmissionsCreateInput['rfpStatus'];
import { SUBMISSION_APPROVAL_STATUS } from '@clm/workflow';
import type { RequestorManagerIds } from '@clm/workflow';
import { TenantNotificationService } from '@clm/notification-tenant';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { ActorPermissionsService } from '../common/actor-permissions.service.js';
import { PROFILE_DELEGATION, ROLE_CODES } from '../common/constants.js';
import type { ActorBucket } from '../form-detail/tab-access/tab-access.js';
import type { PendingApprovalOptions } from '../form-detail/mappers/actions.builder.js';
import {
  findPendingApprovalForActorWithDelegation,
  loadAdminDelegatorBuckets,
} from '../delegation/delegation.access.js';
import { buildDelegationContext } from '../delegation/delegation.resolver.js';
import type { DelegationContext } from '../delegation/delegation.types.js';
import { canEscalateViaProposalEvalAccess } from '../proposal-evaluation/proposal-eval-access.js';
import { resolveActorProfileId } from '../user-management/common/actor.js';
import { allocateModuleCode } from '../configurations/configurations.service.js';
import { WorkflowInstantiationService } from '../workflow-engine/workflow-instantiation.service.js';
import { ensureOpenProposalSubmission } from '../proposals/ensure-open-proposal.js';
import { applyRfpReferbackResubmit } from './refer-back-resubmit/apply-rfp-referback-resubmit.js';
import {
  initialVendorInvitationStatus,
  resolveRfpPersistStatuses,
} from './resolve-rfp-persist-statuses.js';
import {
  RFP_MODULE_PREFIX,
  shouldBypassRfpWorkflow,
} from './rfp-workflow-bypass.js';
import {
  RFP_SAVE_INTENT,
  RFP_START_SOURCE,
  RFP_STATUS,
  RFP_VENDOR_INVITATION_STATUS,
  type RfpSaveIntent,
} from './rfp-status.js';
import {
  assemblePayloadFromResponses,
  mapPayloadToResponseRows,
  mergeReferbackPayload,
  type FieldForMapping,
} from '../form-submissions/form-submissions.value.mapper.js';
import {
  ATTACHMENT_KIND,
  ATTACHMENT_SOURCE_FORM_SUBMISSION,
  mapAttachmentsWithDownloadUrls,
  planAttachmentReuse,
} from '../form-submissions/file-attachments.helper.js';
import {
  assertOwnedFileKey,
  presignDownloadUrlsByFileKey,
} from '../common/s3-presign.helper.js';
import {
  ExtendRfpDeadlineRequestDto,
  type ExtendRfpDeadlineResponseDto,
  EscalateFinalAwardRequestDto,
  type EscalateFinalAwardResponseDto,
  GetRfpFormResponseDto,
  ListRfpFormsRequestDto,
  ListRfpFormsResponseDto,
  SaveRfpFormRequestDto,
  SaveRfpFormResponseDto,
  ListProposalClarificationsResponseDto,
  ListRfpClarificationsResponseDto,
  RfpClarificationListItemDto,
  RespondRfpClarificationRequestDto,
  type RespondRfpClarificationResponseDto,
  RespondProposalClarificationBatchRequestDto,
  type RespondProposalClarificationsBatchResponseDto,
  INVITE_RFP_VENDORS_TYPE,
  InviteRfpVendorsRequestDto,
  type InviteRfpVendorsResponseDto,
  StartRfpEvaluationRequestDto,
  type StartRfpEvaluationResponseDto,
} from './dto/index.js';
import {
  dateOnlyIso,
  isExtendableRfpStatus,
  isValidExtensionDate,
  nextStatusAfterDeadlineExtend,
  parseUtcDateOnly,
  toUtcDateOnly,
} from './rfp-deadline.js';
import { emitRfpDeadlineMails } from './rfp-deadline-mail.js';
import { notifyRfpPendingOnSubmit } from './rfp-workflow-mail.js';
import { notifyRfpPublished } from './rfp-published-mail.js';
import {
  emitClarificationRaised,
  emitClarificationResponded,
  emitEvaluatorClarificationResponded,
} from './rfp-clarifications-mail.js';
import {
  CLARIFICATION_DOC_INCLUDE,
  assertActiveCategoryIds,
  createProposalClarificationDocuments,
  createRfpVendorQuestionDocuments,
  parseClarificationDocuments,
  requireClarificationCategoryId,
  stampDocumentCategory,
  type ClarificationDocRow,
} from './clarification-documents.js';
import {
  CLARIFICATION_STATUS,
  PROPOSAL_CLARIFICATION_DB_STATUS,
  canRaiseClarificationOnRfpStatus,
  canViewProposalClarifications,
  isClarificationPastEvaluationStart,
  isClarificationAnswered,
  isClarificationInviteBlocked,
  isProposalClarificationAnswered,
  profileDisplayName,
  requiredClarificationMessage,
  toClarificationListItem,
  toClarificationMessages,
  toProposalClarificationListItem,
  type ClarificationRowInput,
} from './rfp-clarifications.js';
import { PROPOSAL_STATUS } from '../proposal-evaluation/proposal-evaluation.constants.js';
import {
  allProposalClarificationsAnswered,
  resolveProposalStatusAfterClarificationRespond,
} from '../proposal-evaluation/proposal-status.helpers.js';
import { RFP_EVALUATION_APPROVAL_SCOPE } from '../proposal-evaluation/approval-scope.js';
import { notifyFinalAwardEscalation } from '../proposal-evaluation/evaluation-pending-mail.js';
import { RfpScheduleSync } from './rfp-schedule-sync.js';
import { OpenRfpInvitationsJob } from '../cron/jobs/open-rfp-invitations.job.js';
import { CloseRfpSubmissionsJob } from '../cron/jobs/close-rfp-submissions.job.js';
import { emitVendorEvaluationWindowClosedMails } from './vendor-evaluation-window-closed-mail.js';
import {
  isRfpDetailTabType,
  RFP_DETAIL_TAB_TYPES,
  resolveRfpListViewFunction,
  type RfpDetailTabType,
} from './detail/constants/tab-types.js';
import { resolveRfpApprovedListAccess } from './detail/rfp-approved-access.js';
import {
  assertRfpTabRecordAccess,
  type ApprovalRowForAccess,
} from './detail/tab-access.js';
import { listItemFromViewRow } from './rfp-list-item.js';
import {
  optionalDate,
  optionalTrim,
  parseListInt,
  queryRfpListView,
} from './rfp-list.query.js';
import {
  clip,
  currencyCode,
  evaluationCriteriaRows,
  isToggleOn,
  lookupId,
  lookupIds,
  firstInvalidRfpPayloadEnum,
  toBudgetType,
  toCategory,
  toDateOnly,
  toDecimal,
  toPriority,
  toRfpType,
  toYesNoBoolean,
  type RfpSaveStatus,
} from './rfp.mapper.js';
import { loadRfpActivityHistory } from './detail/load-rfp-activity.js';

type Tx = Prisma.TransactionClient;

@Injectable()
export class RfpService {
  constructor(
    private readonly db: PrismaService,
    private readonly workflowInstantiation: WorkflowInstantiationService,
    private readonly actorPermissions: ActorPermissionsService,
    private readonly tenantNotifications: TenantNotificationService,
    private readonly rfpScheduleSync: RfpScheduleSync,
    private readonly openRfpInvitationsJob: OpenRfpInvitationsJob,
    private readonly closeRfpSubmissionsJob: CloseRfpSubmissionsJob,
  ) {}

  createDraft(dto: SaveRfpFormRequestDto, session: UserSession) {
    return this.persist(null, dto, session, RFP_SAVE_INTENT.DRAFT);
  }

  submit(dto: SaveRfpFormRequestDto, session: UserSession) {
    return this.persist(null, dto, session, RFP_SAVE_INTENT.SUBMIT);
  }

  updateDraft(id: string, dto: SaveRfpFormRequestDto, session: UserSession) {
    return this.persist(id, dto, session, RFP_SAVE_INTENT.DRAFT);
  }

  submitDraft(id: string, dto: SaveRfpFormRequestDto, session: UserSession) {
    return this.persist(id, dto, session, RFP_SAVE_INTENT.SUBMIT);
  }

  async getById(
    id: string,
    session?: UserSession,
  ): Promise<GetRfpFormResponseDto> {
    const row = await this.db.rfpSubmissions.findFirst({
      where: { id, isActive: true },
      include: {
        departments: { select: { name: true } },
        rfpVendorInvitations: {
          where: { isActive: true },
          include: {
            organisations: { select: { id: true, organisationCode: true } },
          },
        },
        rfpSubmissionResponses: true,
        rfpEvaluationCriteria: {
          where: { isActive: true },
          orderBy: { createdAt: 'asc' },
        },
      },
    });
    if (!row) {
      throw new NotFoundException('RFP submission not found');
    }
    if (!row.rfpTemplateId) {
      throw new BadRequestException('RFP is missing a form template');
    }

    const fields = await this.loadTemplateFields(
      this.db,
      row.rfpTemplateId,
      false,
    );
    const attachmentRows = await this.db.fileAttachments.findMany({
      where: {
        sourceType: ATTACHMENT_SOURCE_FORM_SUBMISSION,
        sourceId: row.id,
        isActive: true,
      },
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        kind: true,
        fieldKey: true,
        fileKey: true,
        originalFileName: true,
        fileType: true,
        sizeInBytes: true,
      },
    });
    const attachments = await mapAttachmentsWithDownloadUrls(attachmentRows);
    const payload = assemblePayloadFromResponses(
      fields,
      row.rfpSubmissionResponses,
      attachments,
    );

    const vendors = row.rfpVendorInvitations.map((invite) => ({
      id: invite.vendorId,
      code: invite.organisations.organisationCode,
    }));
    if (vendors.length) payload.vendor = vendors;

    if (row.rfpEvaluationCriteria.length) {
      payload.evaluation_criteria = {
        rows: row.rfpEvaluationCriteria.map((c) => ({
          id: c.id,
          criteria: c.criteriaName ?? '',
          description: c.description ?? '',
          weight: c.weight ?? '',
          score: c.maximumScore ?? '',
        })),
      };
      if (payload.include_evaluation_criteria == null) {
        payload.include_evaluation_criteria = 'true';
      }
    }

    if (
      payload.department &&
      typeof payload.department === 'object' &&
      !Array.isArray(payload.department)
    ) {
      payload.department = {
        ...(payload.department as Record<string, unknown>),
        name: row.departments?.name ?? null,
      };
    } else if (!payload.department && row.departments?.name) {
      payload.department = row.departments.name;
    }

    if (payload.include_evaluation_criteria === true) {
      payload.include_evaluation_criteria = 'true';
    } else if (payload.include_evaluation_criteria === false) {
      payload.include_evaluation_criteria = 'false';
    }

    if (
      row.evaluationStartDate &&
      (payload.vendor_question_deadline == null ||
        payload.vendor_question_deadline === '')
    ) {
      payload.vendor_question_deadline = dateOnlyIso(row.evaluationStartDate);
    }
    if (
      row.submissionStartDate &&
      (payload.submission_start_date == null ||
        payload.submission_start_date === '')
    ) {
      payload.submission_start_date = dateOnlyIso(row.submissionStartDate);
    }
    if (
      row.submissionDeadline &&
      (payload.submission_deadline == null ||
        payload.submission_deadline === '')
    ) {
      payload.submission_deadline = dateOnlyIso(row.submissionDeadline);
    }

    let canExtendDeadline = false;
    if (
      session &&
      row.rfpStatus &&
      isExtendableRfpStatus(row.rfpStatus) &&
      row.createdBy
    ) {
      const actorId = await resolveActorProfileId(this.db, session);
      canExtendDeadline = actorId === row.createdBy;
    }

    return {
      id: row.id,
      formTemplateId: row.rfpTemplateId,
      rfpName: row.rfpName ?? null,
      rfpNumber: row.rfpNumber ?? null,
      status: row.rfpStatus ?? '',
      isActive: row.isActive ?? true,
      payload,
      submissionDeadline: row.submissionDeadline
        ? dateOnlyIso(row.submissionDeadline)
        : null,
      evaluationStartDate: row.evaluationStartDate
        ? dateOnlyIso(row.evaluationStartDate)
        : null,
      canExtendDeadline,
    };
  }

  async extendDeadline(
    id: string,
    dto: ExtendRfpDeadlineRequestDto,
    session: UserSession,
  ): Promise<ExtendRfpDeadlineResponseDto> {
    const actorId = await resolveActorProfileId(this.db, session);
    const next = parseUtcDateOnly(dto.submissionDeadline ?? '');
    if (!next) {
      throw new BadRequestException('submissionDeadline must be YYYY-MM-DD');
    }

    const existing = await this.db.rfpSubmissions.findFirst({
      where: { id, isActive: true },
      select: {
        id: true,
        createdBy: true,
        rfpStatus: true,
        rfpTemplateId: true,
        submissionDeadline: true,
      },
    });
    if (!existing) {
      throw new NotFoundException('RFP submission not found');
    }
    if (existing.createdBy !== actorId) {
      throw new ForbiddenException(
        'Only the requestor can extend this deadline',
      );
    }
    if (!isExtendableRfpStatus(existing.rfpStatus ?? '')) {
      throw new BadRequestException(
        'Deadline can only be extended when the RFP is open or no proposals were received',
      );
    }
    const today = toUtcDateOnly(new Date());
    if (!isValidExtensionDate(next, today, existing.submissionDeadline)) {
      throw new BadRequestException(
        'New deadline must be after today and after the current deadline',
      );
    }

    const now = new Date();
    const previousDeadline = existing.submissionDeadline;
    const nextStatus = nextStatusAfterDeadlineExtend(existing.rfpStatus ?? '');
    await this.db.$transaction(async (tx) => {
      await tx.rfpSubmissions.update({
        where: { id },
        data: {
          submissionDeadline: next,
          rfpStatus: nextStatus as rfp_status,
          updatedBy: actorId,
          updatedAt: now,
        },
      });
      if (existing.rfpTemplateId) {
        await tx.rfpSubmissionResponses.updateMany({
          where: {
            rfpSubmissionId: id,
            formFields: { fieldKey: 'submission_deadline' },
          },
          data: {
            valueDate: next,
            updatedBy: actorId,
            updatedAt: now,
          },
        });
      }
    });

    await emitRfpDeadlineMails(
      { db: this.db, tenantNotifications: this.tenantNotifications },
      {
        kind: 'deadline_extended',
        rfpId: id,
        previousDeadline: previousDeadline ?? undefined,
      },
    );

    await this.rfpScheduleSync.afterPublished(id);

    return {
      id,
      status: nextStatus,
      submissionDeadline: dateOnlyIso(next),
      message: 'Submission deadline extended',
    };
  }

  async inviteVendors(
    id: string,
    dto: InviteRfpVendorsRequestDto,
    session: UserSession,
  ): Promise<InviteRfpVendorsResponseDto> {
    const actorId = await resolveActorProfileId(this.db, session);
    const type = dto.type;
    if (
      type !== INVITE_RFP_VENDORS_TYPE.CONTINUE &&
      type !== INVITE_RFP_VENDORS_TYPE.EXTEND_AND_INVITE
    ) {
      throw new BadRequestException(
        "type must be 'continue' or 'extend_and_invite'",
      );
    }

    const existing = await this.db.rfpSubmissions.findFirst({
      where: { id, isActive: true },
      select: {
        id: true,
        createdBy: true,
        rfpStatus: true,
        submissionStartDate: true,
        submissionDeadline: true,
      },
    });
    if (!existing) {
      throw new NotFoundException('RFP submission not found');
    }
    if (existing.createdBy !== actorId) {
      throw new ForbiddenException(
        'Only the requestor can manually invite vendors',
      );
    }
    if (existing.rfpStatus !== RFP_STATUS.PUBLISHED) {
      throw new BadRequestException(
        'Vendor invitations can only be sent when the RFP is published',
      );
    }

    const eligibleInvitationCount = await this.db.rfpVendorInvitations.count({
      where: {
        rfpSubmissionId: id,
        isActive: true,
        status: RFP_VENDOR_INVITATION_STATUS.OPEN,
      },
    });
    if (eligibleInvitationCount === 0) {
      throw new BadRequestException(
        'No eligible vendor invitations available for this RFP',
      );
    }

    let nextDeadline = existing.submissionDeadline;
    if (type === INVITE_RFP_VENDORS_TYPE.EXTEND_AND_INVITE) {
      const parsed = parseUtcDateOnly(dto.submissionDeadline ?? '');
      if (!parsed) {
        throw new BadRequestException('submissionDeadline must be YYYY-MM-DD');
      }
      const today = toUtcDateOnly(new Date());
      if (!isValidExtensionDate(parsed, today, existing.submissionDeadline)) {
        throw new BadRequestException(
          'New deadline must be after today and after the current deadline',
        );
      }
      if (
        existing.submissionStartDate &&
        toUtcDateOnly(parsed) <= toUtcDateOnly(existing.submissionStartDate)
      ) {
        throw new BadRequestException(
          'New deadline must be after the submission start date',
        );
      }

      await this.db.$transaction(async (tx) => {
        await tx.rfpSubmissions.update({
          where: { id },
          data: {
            submissionDeadline: parsed,
            updatedBy: actorId,
            updatedAt: new Date(),
          },
        });
        await tx.rfpSubmissionResponses.updateMany({
          where: {
            rfpSubmissionId: id,
            formFields: { fieldKey: 'submission_deadline' },
          },
          data: {
            valueDate: parsed,
            updatedBy: actorId,
            updatedAt: new Date(),
          },
        });
      });
      nextDeadline = parsed;
    }

    const result = await this.openRfpInvitationsJob.processOne(id, {
      ignoreStartDate: true,
      vendorInvitationSent: RFP_START_SOURCE.MANUAL,
    });
    if (result.opened === 0 || result.invitationsMovedToInvited === 0) {
      throw new BadRequestException(
        'Vendor invitations are already sent or this RFP cannot be opened',
      );
    }
    await this.rfpScheduleSync.afterPublished(id);

    return {
      id,
      status: RFP_STATUS.OPEN,
      submissionDeadline: nextDeadline ? dateOnlyIso(nextDeadline) : null,
      invitationsMovedToInvited: result.invitationsMovedToInvited,
      inviteEmailsSent: result.inviteEmailsSent,
      message: 'Vendor invitations sent',
    };
  }

  /**
   * Requestor early-starts proposal evaluation while RFP is still open
   * (before submission-deadline cron). Reuses CloseRfpSubmissionsJob.startEvaluationEarly
   * (same status + approval setup as deadline cron). Then notifies vendors still
   * invited/viewed. Empty body is fine — warning path is derived server-side.
   */
  async startEvaluation(
    id: string,
    _dto: StartRfpEvaluationRequestDto,
    session: UserSession,
  ): Promise<StartRfpEvaluationResponseDto> {
    const actorId = await resolveActorProfileId(this.db, session);
    const existing = await this.db.rfpSubmissions.findFirst({
      where: { id, isActive: true },
      select: {
        id: true,
        createdBy: true,
        rfpStatus: true,
        requesterName: true,
        userProfiles_rfpSubmissions_createdByTouserProfiles: {
          select: { firstName: true, lastName: true },
        },
      },
    });
    if (!existing) {
      throw new NotFoundException('RFP submission not found');
    }
    if (existing.createdBy !== actorId) {
      throw new ForbiddenException(
        'Only the requestor can start proposal evaluation',
      );
    }
    if (existing.rfpStatus !== RFP_STATUS.OPEN) {
      throw new BadRequestException(
        'Proposal evaluation can only be started when the RFP is open',
      );
    }

    const submittedCount = await this.db.proposalSubmissions.count({
      where: {
        rfpSubmissionId: id,
        isActive: true,
        status: PROPOSAL_STATUS.SUBMITTED,
      },
    });
    if (submittedCount < 1) {
      throw new BadRequestException(
        'At least one submitted proposal is required to start evaluation',
      );
    }

    const pendingVendorCount = await this.db.rfpVendorInvitations.count({
      where: {
        rfpSubmissionId: id,
        isActive: true,
        status: {
          in: [
            RFP_VENDOR_INVITATION_STATUS.INVITED,
            RFP_VENDOR_INVITATION_STATUS.VIEWED,
          ],
        },
      },
    });

    const early = await this.closeRfpSubmissionsJob.startEvaluationEarly(id);
    if (early.evaluated === 0) {
      throw new BadRequestException(
        early.skippedReason ||
          'Unable to start proposal evaluation for this RFP',
      );
    }
    if (early.evaluationWorkflowsStarted === 0) {
      throw new BadRequestException(
        early.skippedReason ||
          'RFP moved to under evaluation but evaluation workflow did not start',
      );
    }

    let pendingVendorsNotified = 0;
    if (pendingVendorCount > 0) {
      const profile =
        existing.userProfiles_rfpSubmissions_createdByTouserProfiles;
      const requestorName =
        existing.requesterName?.trim() ||
        `${profile?.firstName ?? ''} ${profile?.lastName ?? ''}`.trim() ||
        'RFP requestor';
      pendingVendorsNotified = await emitVendorEvaluationWindowClosedMails(
        { db: this.db, tenantNotifications: this.tenantNotifications },
        { rfpId: id, requestorName },
      );
    }

    return {
      id,
      status: RFP_STATUS.UNDER_EVALUATION,
      evaluationWorkflowStarted: true,
      pendingVendorsNotified,
      message: 'Proposal evaluation workflow started',
    };
  }

  async escalateFinalAward(
    id: string,
    dto: EscalateFinalAwardRequestDto,
    session: UserSession,
  ): Promise<EscalateFinalAwardResponseDto> {
    const actor = await this.resolveEscalationActor(session);

    const rfp = await this.db.rfpSubmissions.findFirst({
      where: { id, isActive: true },
      select: {
        id: true,
        rfpStatus: true,
        userProfiles_rfpSubmissions_createdByTouserProfiles: {
          select: {
            primaryManagerId: true,
            secondaryManagerId: true,
          },
        },
      },
    });
    if (!rfp) {
      throw new NotFoundException('RFP submission not found');
    }
    if (rfp.rfpStatus !== RFP_STATUS.UNDER_EVALUATION) {
      throw new BadRequestException(
        'Final award escalation is only available during proposal evaluation.',
      );
    }

    const pendingFinal = await this.db.submissionApprovals.findFirst({
      where: {
        rfpSubmissionId: id,
        ...RFP_EVALUATION_APPROVAL_SCOPE,
        isActive: true,
        approvalStatus: SUBMISSION_APPROVAL_STATUS.PENDING,
        isFinalApprover: true,
      },
      select: {
        id: true,
        roleId: true,
        userId: true,
        delegateUserId: true,
        departmentId: true,
        approvalStatus: true,
        isReportingManager: true,
        isFinalApprover: true,
        workflowLevelId: true,
        groupApprovalResolution: true,
        workflowLevels: {
          select: { delegationApproval: true },
        },
      },
    });
    if (!pendingFinal) {
      throw new BadRequestException(
        'No pending final evaluation level found for this RFP.',
      );
    }

    const createdByProfile =
      rfp.userProfiles_rfpSubmissions_createdByTouserProfiles;
    const requestorManagers: RequestorManagerIds | null = createdByProfile
      ? {
          primaryManagerId: createdByProfile.primaryManagerId,
          secondaryManagerId: createdByProfile.secondaryManagerId,
        }
      : null;
    const delegationEnabled =
      pendingFinal.workflowLevels?.delegationApproval === true;
    const delegationCtx = delegationEnabled
      ? await buildDelegationContext(this.db, {
          approval: {
            id: pendingFinal.id,
            submissionId: id,
            workflowLevelId: pendingFinal.workflowLevelId,
            roleId: pendingFinal.roleId,
            departmentId: pendingFinal.departmentId,
            userId: pendingFinal.userId,
            delegateUserId: pendingFinal.delegateUserId,
            approvalStatus: pendingFinal.approvalStatus,
            isReportingManager: pendingFinal.isReportingManager,
            groupApprovalResolution: pendingFinal.groupApprovalResolution,
          },
          delegationEnabled: true,
          requestorManagers,
        })
      : null;

    const canEscalate = canEscalateViaProposalEvalAccess({
      rfpStatus: rfp.rfpStatus ?? '',
      pending: {
        id: pendingFinal.id,
        roleId: pendingFinal.roleId,
        userId: pendingFinal.userId,
        delegateUserId: pendingFinal.delegateUserId,
        departmentId: pendingFinal.departmentId,
        approvalStatus: pendingFinal.approvalStatus,
        isReportingManager: pendingFinal.isReportingManager,
        isFinalApprover: pendingFinal.isFinalApprover,
      },
      actor,
      requestorManagers,
      delegationEnabled,
      delegationCtx,
      adminDelegatorBuckets: actor.adminDelegatorBuckets,
    });
    if (!canEscalate) {
      throw new ForbiddenException(
        'Only tenant administrators can escalate final award selection.',
      );
    }

    await notifyFinalAwardEscalation(
      { db: this.db, tenantNotifications: this.tenantNotifications },
      { rfpId: id, comment: dto.comment },
    );

    return { success: true };
  }

  private async resolveEscalationActor(
    session: UserSession,
  ): Promise<ActorBucket> {
    const profileId = await resolveActorProfileId(this.db, session);
    const { isAdmin } =
      await this.actorPermissions.resolveForProfile(profileId);
    const mappings = await this.db.userMapping.findMany({
      where: { userId: profileId, isActive: true },
      select: {
        roleId: true,
        departmentId: true,
        role: { select: { code: true } },
      },
    });
    const hasDelegateUserRole = mappings.some(
      (m) => m.role.code === PROFILE_DELEGATION.roleCode,
    );
    const adminDelegatorBuckets = hasDelegateUserRole
      ? await loadAdminDelegatorBuckets(this.db, profileId)
      : [];
    return {
      profileId,
      isAdmin:
        isAdmin || mappings.some((m) => m.role.code === ROLE_CODES.ADMIN),
      roleIds: [...new Set(mappings.map((m) => m.roleId))],
      departmentIds: [...new Set(mappings.map((m) => m.departmentId))],
      hasDelegateUserRole,
      adminDelegatorIds: adminDelegatorBuckets.map((b) => b.profileId),
      adminDelegatorBuckets,
    };
  }

  async raiseClarification(
    id: string,
    dto: RespondRfpClarificationRequestDto,
    session: UserSession,
  ): Promise<RfpClarificationListItemDto> {
    const message = requiredClarificationMessage(dto.message);
    if (!message) {
      throw new BadRequestException('message is required');
    }
    const actorId = await resolveActorProfileId(this.db, session);
    const org = await this.db.organisations.findFirst({
      where: { linkedUserProfileId: actorId, isActive: true },
      select: { id: true, organisationName: true },
    });
    if (!org) {
      throw new ForbiddenException(
        'Only invited vendors can raise a clarification.',
      );
    }
    const rfp = await this.db.rfpSubmissions.findFirst({
      where: { id, isActive: true },
      select: { id: true, rfpStatus: true, evaluationStartDate: true },
    });
    if (!rfp) {
      throw new NotFoundException('RFP submission not found');
    }
    if (!canRaiseClarificationOnRfpStatus(rfp.rfpStatus)) {
      throw new ForbiddenException(
        'Clarifications cannot be raised on this RFP.',
      );
    }
    if (isClarificationPastEvaluationStart(rfp.evaluationStartDate)) {
      throw new ForbiddenException(
        'Clarifications cannot be raised after the evaluation start date.',
      );
    }
    const invitation = await this.db.rfpVendorInvitations.findFirst({
      where: {
        rfpSubmissionId: id,
        vendorId: org.id,
        isActive: true,
      },
      select: { status: true },
    });
    if (!invitation || isClarificationInviteBlocked(invitation.status)) {
      throw new ForbiddenException(
        'Only invited vendors can raise a clarification.',
      );
    }
    const proposal = await this.db.proposalSubmissions.findFirst({
      where: {
        rfpSubmissionId: id,
        vendorId: org.id,
        isActive: true,
      },
      select: { status: true },
    });
    const proposalStatus = proposal?.status?.trim().toLowerCase() ?? '';
    if (proposalStatus === 'declined' || proposalStatus === 'withdrawn') {
      throw new ForbiddenException(
        'Clarifications cannot be raised on a declined or withdrawn proposal.',
      );
    }
    const categoryId = requireClarificationCategoryId(dto.categoryId);
    const documentsInput = stampDocumentCategory(
      parseClarificationDocuments(dto.documents, {
        fileKey: dto.fileKey,
        originalFileName: dto.originalFileName,
        fileType: dto.fileType,
        sizeInBytes: dto.sizeInBytes,
        description: dto.description,
      }),
      categoryId,
    );

    const row = await this.db.$transaction(async (tx) => {
      await assertActiveCategoryIds(tx, [categoryId]);
      const created = await tx.rfpVendorQuestions.create({
        data: {
          rfpSubmissionId: id,
          vendorId: org.id,
          questionText: message,
          subject: dto.subject?.trim() || null,
          categoryId,
          createdBy: actorId,
          updatedBy: actorId,
        },
        include: {
          documentCategories: { select: { id: true, code: true, name: true } },
        },
      });
      await createRfpVendorQuestionDocuments(tx, {
        questionId: created.id,
        rfpId: id,
        actorId,
        direction: 'vendor_to_requestor',
        documents: documentsInput,
      });
      return created;
    });

    await emitClarificationRaised(
      { db: this.db, tenantNotifications: this.tenantNotifications },
      {
        rfpId: id,
        questionId: row.id,
        questionText: row.questionText,
      },
    );
    const input = {
      id: row.id,
      questionText: row.questionText,
      responseText: row.responseText,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      vendorId: org.id,
      vendorName: org.organisationName,
      subject: row.subject,
      categoryId: row.documentCategories.id,
      categoryCode: row.documentCategories.code,
      categoryName: row.documentCategories.name,
    };
    const documents = await this.loadOpenRfpClarificationDocuments(row.id);
    return {
      ...toClarificationListItem(input),
      messages: toClarificationMessages(input, org.organisationName),
      ...(documents.length ? { documents } : {}),
    };
  }

  async listClarifications(
    id: string,
    vendorId?: string,
  ): Promise<ListRfpClarificationsResponseDto> {
    const rfp = await this.requireActiveRfp(id);

    // Filter by vendor if provided
    const whereClause: Prisma.rfpVendorQuestionsWhereInput = {
      rfpSubmissionId: id,
      isActive: true,
      ...(vendorId && { vendorId }),
    };

    const rows = await this.db.rfpVendorQuestions.findMany({
      where: whereClause,
      orderBy: { createdAt: 'desc' },
      include: {
        organisations: { select: { id: true, organisationName: true } },
        documentCategories: {
          select: { id: true, code: true, name: true },
        },
        rfpVendorQuestionDocuments: {
          where: { isActive: true },
          include: {
            fileAttachments: {
              select: {
                id: true,
                originalFileName: true,
                fileType: true,
                fileKey: true,
              },
            },
            documentCategories: {
              select: { id: true, code: true, name: true },
            },
          },
        },
        fileAttachments_clarificationDocument: {
          select: {
            id: true,
            originalFileName: true,
            fileType: true,
            fileKey: true,
          },
        },
      },
    });
    const ownerName = profileDisplayName(
      rfp.userProfiles_rfpSubmissions_createdByTouserProfiles,
      'RFP owner',
    );
    const items = await Promise.all(
      rows.map(async (row) => {
        const input = toQuestionInput(row);
        const documents = await this.toClarificationDocumentsFromRows(
          row.rfpVendorQuestionDocuments.length
            ? row.rfpVendorQuestionDocuments
            : row.fileAttachments_clarificationDocument
              ? [
                  {
                    fileAttachments: row.fileAttachments_clarificationDocument,
                    documentCategories: null,
                    description: null,
                    direction: 'vendor_to_requestor' as const,
                  },
                ]
              : [],
        );
        return {
          ...toClarificationListItem(input),
          messages: toClarificationMessages(input, ownerName),
          ...(documents.length ? { documents } : {}),
        };
      }),
    );
    return { items };
  }

  async respondToClarification(
    id: string,
    clarificationId: string,
    dto: RespondRfpClarificationRequestDto,
    session: UserSession,
  ): Promise<RespondRfpClarificationResponseDto> {
    const message = requiredClarificationMessage(dto.message);
    if (!message) {
      throw new BadRequestException('message is required');
    }
    const actorId = await resolveActorProfileId(this.db, session);
    const rfp = await this.requireActiveRfp(id);
    if (rfp.createdBy !== actorId) {
      throw new ForbiddenException(
        'Only the requestor can respond to this clarification.',
      );
    }
    const row = await this.loadQuestion(id, clarificationId);
    if (isClarificationAnswered(row.responseText)) {
      throw new HttpException(
        {
          code: 'ALREADY_ANSWERED',
          message: 'This clarification has already been answered.',
        },
        HttpStatus.CONFLICT,
      );
    }
    const now = new Date();
    const documentsInput = stampDocumentCategory(
      parseClarificationDocuments(dto.documents, {
        fileKey: dto.fileKey,
        originalFileName: dto.originalFileName,
        fileType: dto.fileType,
        sizeInBytes: dto.sizeInBytes,
        description: dto.description,
      }),
      row.categoryId,
    );
    await this.db.$transaction(async (tx) => {
      await tx.rfpVendorQuestions.update({
        where: { id: clarificationId },
        data: {
          responseText: message,
          rfpRequesterId: actorId,
          updatedBy: actorId,
          updatedAt: now,
        },
      });
      await createRfpVendorQuestionDocuments(tx, {
        questionId: clarificationId,
        rfpId: id,
        actorId,
        direction: 'requestor_to_vendor',
        documents: documentsInput,
      });
    });
    await emitClarificationResponded(
      { db: this.db, tenantNotifications: this.tenantNotifications },
      {
        rfpId: id,
        questionId: clarificationId,
        questionText: row.questionText,
        raisedById: row.createdBy,
        vendorId: row.vendorId,
      },
    );
    return {
      success: true,
      clarificationId,
      status: CLARIFICATION_STATUS.ANSWERED,
      respondedAt: now.toISOString(),
    };
  }

  async listProposalClarifications(
    rfpId: string,
    proposalId: string,
    session: UserSession,
    tabTypeRaw?: string,
  ): Promise<ListProposalClarificationsResponseDto> {
    const scoped = await this.requireProposalClarificationScope(
      rfpId,
      proposalId,
      session,
      'view',
      tabTypeRaw,
    );
    const invitedVendorIds = await this.db.rfpVendorInvitations.findMany({
      where: { rfpSubmissionId: rfpId, isActive: true },
      select: { vendorId: true },
    });
    const allowedVendorIds = invitedVendorIds.map((inv) => inv.vendorId);
    const rows = await this.db.proposalClarifications.findMany({
      where: {
        proposalSubmissionId: proposalId,
        proposalSubmissions: {
          vendorId: { in: allowedVendorIds },
        },
      },
      orderBy: { requestedAt: 'desc' },
      include: {
        userProfiles_proposalClarifications_requestedByTouserProfiles: {
          select: { firstName: true, lastName: true },
        },
        documentCategories: { select: { id: true, code: true, name: true } },
      },
    });
    const docsByClarificationId = await this.proposalClarificationDocsById(
      rows.map((row) => row.id),
    );
    const vendorName = scoped.proposal.organisations?.organisationName ?? null;
    const vendorId = scoped.proposal.vendorId;
    const items = await Promise.all(
      rows.map((row) =>
        this.toProposalClarificationItem(
          {
            ...row,
            proposalClarificationDocuments:
              docsByClarificationId.get(row.id) ?? [],
          },
          vendorId,
          vendorName,
        ),
      ),
    );
    return { items };
  }

  async listRfpProposalClarifications(
    rfpId: string,
  ): Promise<ListProposalClarificationsResponseDto> {
    await this.requireActiveRfp(rfpId);
    const invitedVendorIds = await this.db.rfpVendorInvitations.findMany({
      where: { rfpSubmissionId: rfpId, isActive: true },
      select: { vendorId: true },
    });
    const allowedVendorIds = invitedVendorIds.map((inv) => inv.vendorId);
    if (!allowedVendorIds.length) return { items: [] };
    const rows = await this.db.proposalClarifications.findMany({
      where: {
        proposalSubmissions: {
          rfpSubmissionId: rfpId,
          isActive: true,
          vendorId: { in: allowedVendorIds },
        },
      },
      orderBy: { requestedAt: 'desc' },
      include: {
        userProfiles_proposalClarifications_requestedByTouserProfiles: {
          select: { firstName: true, lastName: true },
        },
        documentCategories: { select: { id: true, code: true, name: true } },
        proposalSubmissions: {
          select: {
            vendorId: true,
            organisations: { select: { organisationName: true } },
          },
        },
      },
    });
    const docsByClarificationId = await this.proposalClarificationDocsById(
      rows.map((row) => row.id),
    );
    const items = await Promise.all(
      rows.map((row) =>
        this.toProposalClarificationItem(
          {
            ...row,
            proposalClarificationDocuments:
              docsByClarificationId.get(row.id) ?? [],
          },
          row.proposalSubmissions.vendorId,
          row.proposalSubmissions.organisations?.organisationName ?? null,
        ),
      ),
    );
    return { items };
  }

  async respondToProposalClarificationsBatch(
    rfpId: string,
    proposalId: string,
    dto: RespondProposalClarificationBatchRequestDto,
    session: UserSession,
  ): Promise<RespondProposalClarificationsBatchResponseDto> {
    if (!dto.clarifications || dto.clarifications.length === 0) {
      throw new BadRequestException(
        'clarifications array is required and cannot be empty',
      );
    }

    // Validate all messages are non-empty
    for (const item of dto.clarifications) {
      const message = requiredClarificationMessage(item.vendorResponse);
      if (!message) {
        throw new BadRequestException(
          `vendorResponse is required for clarification ${item.clarificationId}`,
        );
      }
    }

    // Check permission scope once
    const scoped = await this.requireProposalClarificationScope(
      rfpId,
      proposalId,
      session,
      'respond',
    );

    const results: Array<{
      clarificationId: string;
      success: boolean;
      status: string;
      respondedAt: string;
      error?: string;
    }> = [];

    const now = new Date();

    // Process each clarification
    for (const item of dto.clarifications) {
      const row = await this.db.proposalClarifications.findFirst({
        where: { id: item.clarificationId, proposalSubmissionId: proposalId },
      });

      if (!row) {
        results.push({
          clarificationId: item.clarificationId,
          success: false,
          status: 'error',
          respondedAt: now.toISOString(),
          error: 'Clarification not found',
        });
        continue;
      }

      if (isProposalClarificationAnswered(row)) {
        results.push({
          clarificationId: item.clarificationId,
          success: false,
          status: 'error',
          respondedAt: now.toISOString(),
          error: 'This clarification has already been answered',
        });
        continue;
      }

      // Update clarification
      await this.db.$transaction(async (tx) => {
        await tx.proposalClarifications.update({
          where: { id: item.clarificationId },
          data: {
            vendorResponse: item.vendorResponse.trim(),
            status: PROPOSAL_CLARIFICATION_DB_STATUS.VENDOR_RESPONDED,
            respondedAt: now,
            updatedBy: scoped.actor.profileId,
            updatedAt: now,
          },
        });
        const documentsInput = stampDocumentCategory(
          parseClarificationDocuments(item.documents),
          row.categoryId,
        );
        await createProposalClarificationDocuments(tx, {
          clarificationId: item.clarificationId,
          actorId: scoped.actor.profileId,
          direction: 'vendor_to_evaluator',
          documents: documentsInput,
        });
      });

      // Emit notification for this clarification
      await emitEvaluatorClarificationResponded(
        { db: this.db, tenantNotifications: this.tenantNotifications },
        {
          rfpId,
          questionId: item.clarificationId,
          question: row.question,
          requestedById: row.requestedBy,
          vendorName: scoped.proposal.organisations?.organisationName ?? null,
        },
      );

      results.push({
        clarificationId: item.clarificationId,
        success: true,
        status: CLARIFICATION_STATUS.ANSWERED,
        respondedAt: now.toISOString(),
      });
    }

    const anySucceeded = results.some((r) => r.success);
    if (anySucceeded) {
      await this.db.$transaction(async (tx) => {
        const proposalRow = await tx.proposalSubmissions.findFirst({
          where: { id: proposalId, isActive: true },
          select: { status: true },
        });
        if (proposalRow?.status === PROPOSAL_STATUS.NEED_CLARIFICATION) {
          const allRows = await tx.proposalClarifications.findMany({
            where: { proposalSubmissionId: proposalId },
            select: { vendorResponse: true, status: true },
          });
          const allAnswered = allProposalClarificationsAnswered(allRows);
          const nextStatus = resolveProposalStatusAfterClarificationRespond(
            allAnswered,
            proposalRow.status,
          );
          if (nextStatus !== proposalRow.status) {
            await tx.proposalSubmissions.update({
              where: { id: proposalId },
              data: {
                status: PROPOSAL_STATUS.UNDER_REVIEW,
                updatedBy: scoped.actor.profileId,
                updatedAt: now,
              },
            });
          }
        }
      });
    }

    const allSucceeded = results.every((r) => r.success);
    return {
      success: allSucceeded,
      message: allSucceeded
        ? 'All clarifications answered successfully'
        : 'Some clarifications failed to be answered',
      results,
    };
  }

  // private async requireProposalClarificationScope(
  //   rfpId: string,
  //   proposalId: string,
  //   session: UserSession,
  //   mode: 'view' | 'respond',
  // ) {
  //   const actor = await this.resolveClarificationActor(session);
  //   const rfp = await this.db.rfpSubmissions.findFirst({
  //     where: { id: rfpId, isActive: true },
  //     select: { id: true },
  //   });
  //   if (!rfp) {
  //     throw new NotFoundException('RFP submission not found');
  //   }
  //   const proposal = await this.db.proposalSubmissions.findFirst({
  //     where: { id: proposalId, rfpSubmissionId: rfpId, isActive: true },
  //     select: {
  //       id: true,
  //       vendorId: true,
  //       organisations: { select: { organisationName: true } },
  //     },
  //   });
  //   if (!proposal) {
  //     throw new NotFoundException('Proposal not found');
  //   }
  //   const actorOrg = await this.db.organisations.findFirst({
  //     where: { linkedUserProfileId: actor.profileId, isActive: true },
  //     select: { id: true },
  //   });
  //   const isVendor =
  //     !!proposal.vendorId &&
  //     !!actorOrg?.id &&
  //     proposal.vendorId === actorOrg.id;
  //   if (mode === 'respond') {
  //     if (!isVendor) {
  //       throw new ForbiddenException(
  //         'Only the proposal vendor can respond to this clarification.',
  //       );
  //     }
  //     return { actor, proposal };
  //   }
  //   const evalRows = await this.db.proposalEvaluationApproval.findMany({
  //     where: { proposalSubmissionId: proposalId, isActive: true },
  //     select: {
  //       submissionApprovals: {
  //         select: {
  //           id: true,
  //           roleId: true,
  //           userId: true,
  //           departmentId: true,
  //           isReportingManager: true,
  //         },
  //       },
  //     },
  //   });
  //   const approvalsById = new Map<
  //     string,
  //     {
  //       roleId: string | null;
  //       userId: string | null;
  //       departmentId: string | null;
  //       isReportingManager: boolean;
  //     }
  //   >();
  //   for (const row of evalRows) {
  //     const approval = row.submissionApprovals;
  //     if (!approval) continue;
  //     approvalsById.set(approval.id, approval);
  //   }
  //   const approvals = [...approvalsById.values()];
  //   if (
  //     !canViewProposalClarifications({
  //       actor,
  //       vendorOrganisationId: proposal.vendorId,
  //       actorOrganisationId: actorOrg?.id ?? null,
  //       approvals,
  //     })
  //   ) {
  //     throw new ForbiddenException(
  //       'You do not have access to these clarifications.',
  //     );
  //   }
  //   return { actor, proposal };
  // }

  private async requireProposalClarificationScope(
    rfpId: string,
    proposalId: string,
    session: UserSession,
    mode: 'view' | 'respond',
    tabTypeRaw?: string,
  ) {
    const actor = await this.resolveClarificationActor(session);
    const rfp = await this.db.rfpSubmissions.findFirst({
      where: { id: rfpId, isActive: true },
      select: { id: true, createdBy: true },
    });
    if (!rfp) {
      throw new NotFoundException('RFP submission not found');
    }
    const proposal = await this.db.proposalSubmissions.findFirst({
      where: { id: proposalId, rfpSubmissionId: rfpId, isActive: true },
      select: {
        id: true,
        vendorId: true,
        organisations: { select: { organisationName: true } },
      },
    });
    if (!proposal) {
      throw new NotFoundException('Proposal not found');
    }
    const actorOrg = await this.db.organisations.findFirst({
      where: { linkedUserProfileId: actor.profileId, isActive: true },
      select: { id: true },
    });
    const isVendor =
      !!proposal.vendorId &&
      !!actorOrg?.id &&
      proposal.vendorId === actorOrg.id;
    if (mode === 'respond') {
      if (!isVendor) {
        throw new ForbiddenException(
          'Only the proposal vendor can respond to this clarification.',
        );
      }
      return { actor, proposal };
    }
    const approvals = await this.db.submissionApprovals.findMany({
      where: { rfpSubmissionId: rfpId, isActive: true },
      select: {
        roleId: true,
        userId: true,
        departmentId: true,
        isReportingManager: true,
      },
    });
    if (
      !canViewProposalClarifications({
        actor,
        vendorOrganisationId: proposal.vendorId,
        actorOrganisationId: actorOrg?.id ?? null,
        approvals,
        rfpCreatedBy: rfp.createdBy,
      })
    ) {
      throw new ForbiddenException(
        'You do not have access to these clarifications.',
      );
    }
    if (isVendor) {
      return { actor, proposal };
    }
    await this.assertInternalProposalClarificationView(
      rfpId,
      tabTypeRaw,
      actor,
    );
    return { actor, proposal };
  }

  private async assertInternalProposalClarificationView(
    rfpId: string,
    tabTypeRaw: string | undefined,
    actor: ActorBucket,
  ): Promise<void> {
    if (!isRfpDetailTabType(tabTypeRaw)) {
      throw new BadRequestException(
        'tabType is required and must be a valid RFP tab component code',
      );
    }
    const tabType: RfpDetailTabType = tabTypeRaw;
    const { permissions, isAdmin } =
      await this.actorPermissions.resolveForProfile(actor.profileId);
    const effectiveAdmin = isAdmin || actor.isAdmin;
    if (!permissions.includes(tabType)) {
      throw new ForbiddenException('No permission for this RFP tab');
    }

    const rfp = await this.db.rfpSubmissions.findFirst({
      where: { id: rfpId, isActive: true },
      select: {
        id: true,
        rfpStatus: true,
        createdBy: true,
        department: true,
        userProfiles_rfpSubmissions_createdByTouserProfiles: {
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
            isProposalEvaluation: true,
            levelOrder: true,
            esignEnabled: true,
            esignInitiatedAt: true,
            esignCompletedAt: true,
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
            workflowLevels: {
              select: {
                levelOrder: true,
                delegationApproval: true,
              },
            },
          },
        },
      },
    });
    if (!rfp) {
      throw new NotFoundException('RFP submission not found');
    }

    const createdByProfile =
      rfp.userProfiles_rfpSubmissions_createdByTouserProfiles;
    const requestorManagers: RequestorManagerIds | null = createdByProfile
      ? {
          primaryManagerId: createdByProfile.primaryManagerId,
          secondaryManagerId: createdByProfile.secondaryManagerId,
        }
      : null;

    const rfpApprovals = rfp.submissionApprovals.filter(
      (a) => a.isProposalEvaluation !== true,
    );
    const evalApprovals = rfp.submissionApprovals.filter(
      (a) => a.isProposalEvaluation === true,
    );
    const approvalRows = toClarificationApprovalOptions(rfpApprovals, rfp.id);
    const evalApprovalRows = toClarificationApprovalOptions(
      evalApprovals,
      rfp.id,
    );

    const actorWithAdmin = { ...actor, isAdmin: effectiveAdmin };
    const rfpStatus = rfp.rfpStatus ?? '';
    const bucketRows =
      rfpStatus === RFP_STATUS.UNDER_EVALUATION
        ? evalApprovalRows
        : approvalRows;
    const bucketCtx = await this.buildClarificationDelegationMaps(
      bucketRows.filter(
        (r) => r.approvalStatus === SUBMISSION_APPROVAL_STATUS.PENDING,
      ),
      requestorManagers,
    );
    const pendingInBucket =
      findPendingApprovalForActorWithDelegation(
        bucketRows,
        actorWithAdmin,
        requestorManagers,
        bucketCtx,
      ) != null;

    let accessApprovals: ApprovalRowForAccess[] = bucketRows;
    let actorHasSubsetApproval: boolean | undefined;
    if (tabType === RFP_DETAIL_TAB_TYPES.APPROVED_LIST) {
      const approvedAccess = await resolveRfpApprovedListAccess(this.db, {
        rfpSubmissionId: rfp.id,
        actor: actorWithAdmin,
        publishRows: approvalRows,
        evalRows: evalApprovalRows,
      });
      accessApprovals = approvedAccess.approvals;
      actorHasSubsetApproval = approvedAccess.actorHasSubsetApproval;
    }

    assertRfpTabRecordAccess({
      tabType,
      actor: actorWithAdmin,
      createdBy: rfp.createdBy,
      submissionDepartmentId: rfp.department,
      rfpStatus,
      approvals: accessApprovals,
      requestorManagers,
      actorHasSubsetApproval,
      pendingApprovalInBucket: pendingInBucket,
    });
  }

  private async buildClarificationDelegationMaps(
    pendingRows: PendingApprovalOptions[],
    requestorManagers: RequestorManagerIds | null,
  ): Promise<Map<string, DelegationContext>> {
    const ctxByApprovalId = new Map<string, DelegationContext>();
    for (const row of pendingRows) {
      if (!row.delegationEnabled) continue;
      const ctx = await buildDelegationContext(this.db, {
        approval: {
          id: row.id,
          submissionId: row.submissionId ?? '',
          workflowLevelId: row.workflowLevelId ?? '',
          roleId: row.roleId,
          departmentId: row.departmentId,
          userId: row.userId,
          delegateUserId: row.delegateUserId,
          approvalStatus: row.approvalStatus,
          isReportingManager: row.isReportingManager ?? false,
          groupApprovalResolution: row.groupApprovalResolution,
        },
        delegationEnabled: true,
        requestorManagers,
      });
      if (ctx) ctxByApprovalId.set(row.id, ctx);
    }
    return ctxByApprovalId;
  }

  private async proposalClarificationDocsById(
    clarificationIds: string[],
  ): Promise<Map<string, ClarificationDocRow[]>> {
    const docsByClarificationId = new Map<string, ClarificationDocRow[]>();
    if (clarificationIds.length === 0) return docsByClarificationId;
    const docRows = await this.db.proposalClarificationDocuments.findMany({
      where: {
        proposalClarificationId: { in: clarificationIds },
        isActive: true,
      },
      include: CLARIFICATION_DOC_INCLUDE,
    });
    for (const doc of docRows) {
      const list = docsByClarificationId.get(doc.proposalClarificationId) ?? [];
      list.push(doc);
      docsByClarificationId.set(doc.proposalClarificationId, list);
    }
    return docsByClarificationId;
  }

  private async toProposalClarificationItem(
    row: {
      id: string;
      subject: string | null;
      question: string;
      closedAt: Date | null;
      vendorResponse: string | null;
      status: string;
      requestedAt: Date;
      respondedAt: Date | null;
      createdAt: Date;
      updatedAt: Date;
      documentCategories?: {
        id: string;
        code: string;
        name: string;
      } | null;
      userProfiles_proposalClarifications_requestedByTouserProfiles: {
        firstName: string | null;
        lastName: string | null;
      } | null;
      proposalClarificationDocuments?: ClarificationDocRow[];
    },
    vendorId: string | null,
    vendorName: string | null,
  ) {
    const documents = await this.toClarificationDocumentsFromRows(
      row.proposalClarificationDocuments ?? [],
    );
    return toProposalClarificationListItem({
      id: row.id,
      subject: row.subject,
      question: row.question,
      closedAt: row.closedAt,
      vendorResponse: row.vendorResponse,
      status: row.status,
      requestedAt: row.requestedAt,
      respondedAt: row.respondedAt,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      vendorId,
      vendorName,
      categoryId: row.documentCategories?.id ?? null,
      categoryCode: row.documentCategories?.code ?? null,
      categoryName: row.documentCategories?.name ?? null,
      approverName: profileDisplayName(
        row.userProfiles_proposalClarifications_requestedByTouserProfiles,
        'Approver',
      ),
      documents: documents.length ? documents : undefined,
    });
  }

  private async resolveClarificationActor(
    session: UserSession,
  ): Promise<ActorBucket> {
    const profileId = await resolveActorProfileId(this.db, session);
    const mappings = await this.db.userMapping.findMany({
      where: { userId: profileId, isActive: true },
      select: {
        roleId: true,
        departmentId: true,
        role: { select: { code: true } },
      },
    });
    const { isAdmin: permAdmin } =
      await this.actorPermissions.resolveForProfile(profileId);
    const isAdmin =
      permAdmin || mappings.some((m) => m.role.code === ROLE_CODES.ADMIN);
    return {
      profileId,
      isAdmin,
      roleIds: [...new Set(mappings.map((m) => m.roleId))],
      departmentIds: [...new Set(mappings.map((m) => m.departmentId))],
      hasDelegateUserRole: mappings.some(
        (m) => m.role.code === PROFILE_DELEGATION.roleCode,
      ),
    };
  }

  private async requireActiveRfp(id: string) {
    const rfp = await this.db.rfpSubmissions.findFirst({
      where: { id, isActive: true },
      select: {
        id: true,
        createdBy: true,
        userProfiles_rfpSubmissions_createdByTouserProfiles: {
          select: { firstName: true, lastName: true },
        },
      },
    });
    if (!rfp) {
      throw new NotFoundException('RFP submission not found');
    }
    return rfp;
  }

  private async loadOpenRfpClarificationDocuments(questionId: string) {
    const rows = await this.db.rfpVendorQuestionDocuments.findMany({
      where: { rfpVendorQuestionId: questionId, isActive: true },
      include: {
        fileAttachments: {
          select: {
            id: true,
            originalFileName: true,
            fileType: true,
            fileKey: true,
          },
        },
        documentCategories: {
          select: { id: true, code: true, name: true },
        },
      },
    });
    return this.toClarificationDocumentsFromRows(rows);
  }

  private async toClarificationDocumentsFromRows(
    rows: ClarificationDocRow[],
  ): Promise<
    Array<{
      id: string;
      fileName: string | null;
      fileType: string | null;
      downloadUrl: string | null;
      categoryId: string | null;
      categoryCode: string | null;
      categoryName: string | null;
      description: string | null;
      direction: string | null;
    }>
  > {
    const urlByKey = await presignDownloadUrlsByFileKey(
      rows.map((row) => row.fileAttachments?.fileKey),
    );
    const documents = [];
    for (const row of rows) {
      const doc = row.fileAttachments;
      if (!doc?.id) continue;
      documents.push({
        id: doc.id,
        fileName: doc.originalFileName,
        fileType: doc.fileType,
        downloadUrl: urlByKey.get(doc.fileKey.trim()) ?? null,
        categoryId: row.documentCategories?.id ?? null,
        categoryCode: row.documentCategories?.code ?? null,
        categoryName: row.documentCategories?.name ?? null,
        description: row.description,
        direction: row.direction,
      });
    }
    return documents;
  }

  private async loadQuestion(rfpId: string, clarificationId: string) {
    const row = await this.db.rfpVendorQuestions.findFirst({
      where: {
        id: clarificationId,
        rfpSubmissionId: rfpId,
        isActive: true,
      },
      include: {
        organisations: { select: { id: true, organisationName: true } },
      },
    });
    if (!row) {
      throw new NotFoundException('Clarification not found');
    }
    return row;
  }

  /**
   * Lists RFPs via the reports view function for `tabType`.
   * Email always comes from the session; never from the query string.
   */
  async list(
    query: ListRfpFormsRequestDto,
    session: UserSession,
  ): Promise<ListRfpFormsResponseDto> {
    if (!isRfpDetailTabType(query.tabType)) {
      throw new BadRequestException(
        'tabType is required and must be a valid RFP tab component code',
      );
    }
    const tabType = query.tabType;

    const email = session.user.email?.trim();
    if (!email) {
      throw new BadRequestException('Session email is required');
    }

    await this.assertTabPermission(session, tabType);

    const DEFAULT_LIMIT = 10;
    const DEFAULT_OFFSET = 1;
    const MAX_LIMIT = 100;
    const limit = parseListInt(query.limit, DEFAULT_LIMIT);
    const offset = parseListInt(query.offset, DEFAULT_OFFSET);
    if (limit < 1 || limit > MAX_LIMIT) {
      throw new BadRequestException(`limit must be between 1 and ${MAX_LIMIT}`);
    }
    if (offset < 1) {
      throw new BadRequestException('offset must be >= 1');
    }

    const deadlineFrom = optionalDate(query.deadlineFrom);
    const deadlineTo = optionalDate(query.deadlineTo);
    if (deadlineFrom && deadlineTo && deadlineFrom > deadlineTo) {
      throw new BadRequestException('deadlineFrom cannot be after deadlineTo');
    }

    const viewFn = resolveRfpListViewFunction(tabType);
    const rows = await queryRfpListView(this.db, viewFn, {
      email,
      departmentName: optionalTrim(query.departmentName),
      deadlineFrom,
      deadlineTo,
      status: optionalTrim(query.status),
      search: optionalTrim(query.search),
      limit,
      sqlOffset: offset - 1,
    });

    return {
      items: rows.map((row) => listItemFromViewRow(row)),
      total: rows[0]?._total ?? 0,
      limit,
      offset,
    };
  }

  private async assertTabPermission(
    session: UserSession,
    tabType: string,
  ): Promise<void> {
    const profileId = await resolveActorProfileId(this.db, session);
    const { permissions } =
      await this.actorPermissions.resolveForProfile(profileId);
    if (permissions.includes(tabType)) return;
    throw new ForbiddenException('No permission for this RFP tab');
  }

  /**
   * Refer-back resubmit: requestor updates payload and resumes workflow.
   */
  async updateInReferback(
    id: string,
    dto: SaveRfpFormRequestDto,
    session: UserSession,
  ): Promise<SaveRfpFormResponseDto> {
    if (!dto.formTemplateId?.trim()) {
      throw new BadRequestException('formTemplateId is required');
    }
    if (dto.payload == null || typeof dto.payload !== 'object') {
      throw new BadRequestException('payload is required');
    }
    const actorId = await resolveActorProfileId(this.db, session);

    const result = await this.db.$transaction(async (tx) => {
      const existing = await tx.rfpSubmissions.findFirst({
        where: { id, isActive: true },
        select: {
          id: true,
          rfpStatus: true,
          rfpTemplateId: true,
          createdBy: true,
          isWorkflowApprovalMapped: true,
          rfpSubmissionResponses: true,
          rfpVendorInvitations: {
            where: { isActive: true },
            include: {
              organisations: { select: { id: true, organisationCode: true } },
            },
          },
          rfpEvaluationCriteria: {
            where: { isActive: true },
            orderBy: { createdAt: 'asc' },
          },
        },
      });
      if (!existing) {
        throw new NotFoundException('RFP submission not found');
      }
      if (existing.rfpStatus !== RFP_STATUS.REFER_BACK) {
        throw new BadRequestException(
          'Only referred-back RFPs can be updated via this endpoint',
        );
      }
      if (existing.createdBy !== actorId) {
        throw new BadRequestException(
          'Only the requestor can resubmit this RFP',
        );
      }
      if (
        dto.formTemplateId &&
        existing.rfpTemplateId &&
        existing.rfpTemplateId !== dto.formTemplateId
      ) {
        throw new BadRequestException('formTemplateId does not match this RFP');
      }

      const templateId = existing.rfpTemplateId ?? dto.formTemplateId;
      const fields = await this.loadTemplateFields(tx, templateId, false);

      const attachmentRows = await tx.fileAttachments.findMany({
        where: {
          sourceType: ATTACHMENT_SOURCE_FORM_SUBMISSION,
          sourceId: id,
          isActive: true,
        },
        orderBy: { createdAt: 'asc' },
        select: {
          id: true,
          kind: true,
          fieldKey: true,
          fileKey: true,
          originalFileName: true,
          fileType: true,
          sizeInBytes: true,
        },
      });
      const existingPayload = assemblePayloadFromResponses(
        fields,
        existing.rfpSubmissionResponses,
        await mapAttachmentsWithDownloadUrls(attachmentRows),
      );
      const vendors = existing.rfpVendorInvitations.map((invite) => ({
        id: invite.vendorId,
        code: invite.organisations.organisationCode,
      }));
      if (vendors.length) existingPayload.vendor = vendors;
      if (existing.rfpEvaluationCriteria.length) {
        existingPayload.evaluation_criteria = {
          rows: existing.rfpEvaluationCriteria.map((c) => ({
            id: c.id,
            criteria: c.criteriaName ?? '',
            description: c.description ?? '',
            weight: c.weight ?? '',
            score: c.maximumScore ?? '',
          })),
        };
      }

      // Trust boundary: Postman/UI cannot overwrite businessLogic fields.
      const mergedPayload = mergeReferbackPayload(
        fields,
        dto.payload ?? {},
        existingPayload,
      );
      const safeDto: SaveRfpFormRequestDto = {
        ...dto,
        formTemplateId: templateId,
        payload: mergedPayload,
      };
      this.validate(safeDto, true);

      // submitted first so history can emit reinitiated, then pending approval.
      const parent = await this.buildParent(
        tx,
        safeDto,
        session,
        RFP_STATUS.SUBMITTED,
        true,
      );
      await tx.rfpSubmissions.update({
        where: { id },
        data: {
          ...parent,
          rfpStatus: RFP_STATUS.SUBMITTED,
          updatedBy: actorId,
          updatedAt: new Date(),
        },
      });
      await this.replaceChildren(
        tx,
        id,
        safeDto,
        fields,
        actorId,
        RFP_STATUS.PENDING_APPROVAL,
      );
      if (existing.isWorkflowApprovalMapped) {
        await applyRfpReferbackResubmit(tx, {
          rfpSubmissionId: id,
          actorId,
        });
      }
      await tx.rfpSubmissions.update({
        where: { id },
        data: {
          rfpStatus: RFP_STATUS.PENDING_APPROVAL,
          updatedBy: actorId,
          updatedAt: new Date(),
        },
      });
      return {
        id,
        formTemplateId: templateId,
        status: RFP_STATUS.PENDING_APPROVAL,
        message: 'RFP submission updated',
      };
    });
    await notifyRfpPendingOnSubmit(
      { db: this.db, tenantNotifications: this.tenantNotifications },
      result.id,
    );
    await this.rfpScheduleSync.afterApprovalPending(result.id);
    return result;
  }

  private async persist(
    id: string | null,
    dto: SaveRfpFormRequestDto,
    session: UserSession,
    intent: RfpSaveIntent,
  ): Promise<SaveRfpFormResponseDto> {
    this.validate(dto, intent === RFP_SAVE_INTENT.SUBMIT);
    const actorId = await resolveActorProfileId(this.db, session);
    const bypassWorkflow =
      intent === RFP_SAVE_INTENT.SUBMIT
        ? await shouldBypassRfpWorkflow(this.db)
        : false;
    const { writeStatus, finalStatus, mapWorkflow } = resolveRfpPersistStatuses(
      {
        intent,
        bypassWorkflow,
      },
    );
    const required = intent === RFP_SAVE_INTENT.SUBMIT;

    const result = await this.db.$transaction(async (tx) => {
      // Match contracts: existing drafts may still reference a retired template.
      let templateId = dto.formTemplateId;
      let requireActive = true;
      let existing: {
        id: string;
        rfpStatus: string;
        rfpTemplateId: string | null;
        rfpNumber: string | null;
      } | null = null;

      if (id) {
        existing = await tx.rfpSubmissions.findFirst({
          where: { id, isActive: true },
          select: {
            id: true,
            rfpStatus: true,
            rfpTemplateId: true,
            rfpNumber: true,
          },
        });
        if (!existing) {
          throw new NotFoundException('RFP submission not found');
        }
        if (existing.rfpStatus !== RFP_STATUS.DRAFT) {
          throw new BadRequestException('Only draft RFPs can be updated');
        }
        if (
          existing.rfpTemplateId &&
          existing.rfpTemplateId !== dto.formTemplateId
        ) {
          throw new BadRequestException(
            'formTemplateId does not match this RFP',
          );
        }
        templateId = existing.rfpTemplateId ?? dto.formTemplateId;
        requireActive = false;
      }

      const fields = await this.loadTemplateFields(
        tx,
        templateId,
        requireActive,
      );
      const safeDto: SaveRfpFormRequestDto = {
        ...dto,
        formTemplateId: templateId,
      };
      const parent = await this.buildParent(
        tx,
        safeDto,
        session,
        writeStatus,
        required,
      );

      let rfpId: string;
      if (id && existing) {
        await tx.rfpSubmissions.update({
          where: { id },
          data: {
            ...parent,
            isWorkflowApprovalMapped: mapWorkflow,
            updatedBy: actorId,
            updatedAt: new Date(),
          },
        });
        rfpId = id;
        if (intent === RFP_SAVE_INTENT.SUBMIT && !existing.rfpNumber) {
          await tx.rfpSubmissions.update({
            where: { id: rfpId },
            data: {
              rfpNumber: await allocateModuleCode(tx, RFP_MODULE_PREFIX),
            },
          });
        }
      } else {
        const created = await tx.rfpSubmissions.create({
          data: {
            ...parent,
            isWorkflowApprovalMapped: mapWorkflow,
            createdBy: actorId,
            updatedBy: actorId,
          },
          select: { id: true },
        });
        rfpId = created.id;
        if (intent === RFP_SAVE_INTENT.SUBMIT) {
          await tx.rfpSubmissions.update({
            where: { id: rfpId },
            data: {
              rfpNumber: await allocateModuleCode(tx, RFP_MODULE_PREFIX),
            },
          });
        }
      }

      // Child writes use finalStatus so vendor invites match pending/published rules.
      await this.replaceChildren(
        tx,
        rfpId,
        safeDto,
        fields,
        actorId,
        finalStatus,
      );

      // Skip re-instantiate when approvals already exist (double-submit race /
      // leftover mapped workflow). Refer-back uses updateInReferback + resume.
      if (mapWorkflow) {
        const activeApprovals = await tx.submissionApprovals.count({
          where: {
            rfpSubmissionId: rfpId,
            isProposalEvaluation: false,
            isActive: true,
          },
        });
        if (activeApprovals === 0) {
          await this.workflowInstantiation.instantiate(tx, {
            rfpSubmissionId: rfpId,
            formTemplateId: templateId,
            actorId,
            departmentId: parent.department,
            payload: safeDto.payload,
          });
        }
        // Promote submitted → pending approval (history initiated).
        await tx.rfpSubmissions.update({
          where: { id: rfpId },
          data: {
            rfpStatus: RFP_STATUS.PENDING_APPROVAL,
            updatedBy: actorId,
            updatedAt: new Date(),
          },
        });
      }

      return {
        id: rfpId,
        formTemplateId: templateId,
        status: finalStatus,
        message:
          intent === RFP_SAVE_INTENT.DRAFT ? 'Draft saved' : 'RFP submitted',
      };
    });
    if (result.status === RFP_STATUS.PUBLISHED) {
      await this.rfpScheduleSync.afterPublished(result.id);
      await notifyRfpPublished(
        { db: this.db, tenantNotifications: this.tenantNotifications },
        { rfpId: result.id },
      );
    } else if (result.status === RFP_STATUS.PENDING_APPROVAL) {
      await notifyRfpPendingOnSubmit(
        { db: this.db, tenantNotifications: this.tenantNotifications },
        result.id,
      );
      await this.rfpScheduleSync.afterApprovalPending(result.id);
    }
    return result;
  }

  private validate(dto: SaveRfpFormRequestDto, strictEnums = false): void {
    if (!dto.formTemplateId?.trim()) {
      throw new BadRequestException('formTemplateId is required');
    }
    if (dto.payload == null || typeof dto.payload !== 'object') {
      throw new BadRequestException('payload is required');
    }
    const enumError = firstInvalidRfpPayloadEnum(
      dto.payload as Record<string, unknown>,
      strictEnums,
    );
    if (enumError) {
      throw new BadRequestException(enumError);
    }
  }

  private async buildParent(
    tx: Tx,
    dto: SaveRfpFormRequestDto,
    session: UserSession,
    status: RfpSaveStatus,
    required: boolean,
  ) {
    const p = dto.payload;
    const departmentId = await this.resolveDepartmentId(
      tx,
      lookupId(p.department),
      required,
    );
    const categoryValue =
      typeof p.rfp_category === 'string' ? p.rfp_category.trim() : '';
    if (required && !categoryValue) {
      throw new BadRequestException('RFP category is required');
    }
    const category = categoryValue
      ? await tx.rfpCategoryOption.findFirst({
          where: {
            isActive: true,
            OR: [
              { code: { equals: categoryValue, mode: 'insensitive' } },
              { name: { equals: categoryValue, mode: 'insensitive' } },
            ],
          },
          select: { id: true },
        })
      : null;
    if (categoryValue && !category) {
      throw new BadRequestException('Select an active RFP category');
    }

    return {
      rfpName: clip(p.rfp_name, 50),
      rfpCategory: toCategory(p.rfp_category),
      rfpCategoryId: category?.id ?? null,
      rfpType: toRfpType(p.rfp_type),
      priority: toPriority(p.rfp_priority),
      description: clip(p.description, 20_000),
      scopeOfWork: clip(p.scope_of_work, 20_000),
      businessRequirements: clip(p.business_requirements, 20_000),
      expectedDeliverables: clip(p.expected_deliverables, 20_000),
      requiredServices: clip(p.required_services, 20_000),
      expectedOutcomes: clip(p.expected_outcomes, 20_000),
      requesterName: clip(session.user.name, 50),
      requesterEmail: clip(session.user.email, 50),
      department: departmentId,
      submissionStartDate: toDateOnly(p.submission_start_date),
      submissionDeadline: toDateOnly(p.submission_deadline),
      // ponytail: no separate eval-start field — reuse vendor question deadline
      evaluationStartDate: toDateOnly(p.vendor_question_deadline),
      budgetType: toBudgetType(p.budget_type),
      maximumBudget: toDecimal(p.maximum_budget),
      currency: currencyCode(p.currency),
      taxIncluded: toYesNoBoolean(p.payment_includes_tax),
      rfpStatus: status,
      isEvaluationCriteriaEnabled: isToggleOn(p.include_evaluation_criteria),
      rfpTemplateId: dto.formTemplateId,
      proposalTemplateId: await this.resolveProposalTemplateId(tx, p, required),
    };
  }

  private async resolveProposalTemplateId(
    tx: Tx,
    payload: Record<string, unknown>,
    required: boolean,
  ): Promise<string | null> {
    const fromPayload =
      lookupId(payload.proposal_template) ??
      (typeof payload.proposalTemplateId === 'string'
        ? payload.proposalTemplateId.trim()
        : null);
    if (fromPayload) {
      const found = await tx.formTemplate.findFirst({
        where: {
          id: fromPayload,
          isActive: true,
          formType: { code: 'proposals' },
        },
        select: { id: true },
      });
      if (!found) {
        throw new BadRequestException('Unknown proposal form template');
      }
      return found.id;
    }
    const published = await tx.formTemplate.findFirst({
      where: {
        isActive: true,
        status: 'published',
        formType: { code: 'proposals' },
      },
      select: { id: true },
      orderBy: { updatedAt: 'desc' },
    });
    if (!published && required) {
      throw new BadRequestException(
        'Publish a proposal form template before submitting this RFP.',
      );
    }
    return published?.id ?? null;
  }

  private async syncOpenRfpVendors(
    tx: Tx,
    rfpId: string,
    vendorIds: string[],
    actorId: string,
    rfpCreatedBy: string | null,
  ): Promise<void> {
    const existing = await tx.rfpVendorInvitations.findMany({
      where: { rfpSubmissionId: rfpId, isActive: true },
      select: { vendorId: true },
    });
    const have = new Set(existing.map((row) => row.vendorId));
    const now = new Date();
    for (const vendorId of vendorIds) {
      if (have.has(vendorId)) continue;
      await tx.rfpVendorInvitations.create({
        data: {
          rfpSubmissionId: rfpId,
          vendorId,
          status: RFP_VENDOR_INVITATION_STATUS.INVITED,
          invitationAt: now,
          createdBy: actorId,
          updatedBy: actorId,
        },
      });
      await ensureOpenProposalSubmission(tx, {
        rfpSubmissionId: rfpId,
        vendorId,
        actorId: rfpCreatedBy ?? actorId,
      });
    }
  }

  private async replaceChildren(
    tx: Tx,
    rfpId: string,
    dto: SaveRfpFormRequestDto,
    fields: FieldForMapping[],
    actorId: string,
    status: RfpSaveStatus,
  ): Promise<void> {
    const current = await tx.rfpSubmissions.findFirst({
      where: { id: rfpId },
      select: { rfpStatus: true, createdBy: true },
    });
    const vendorIds = await this.resolveVendorIds(
      tx,
      lookupIds(dto.payload.vendor),
      status === RFP_STATUS.PENDING_APPROVAL ||
        status === RFP_STATUS.PUBLISHED ||
        current?.rfpStatus === RFP_STATUS.OPEN,
    );

    if (current?.rfpStatus === RFP_STATUS.OPEN) {
      await this.syncOpenRfpVendors(
        tx,
        rfpId,
        vendorIds,
        actorId,
        current.createdBy,
      );
    } else {
      await tx.rfpVendorInvitations.deleteMany({
        where: { rfpSubmissionId: rfpId },
      });
      if (vendorIds.length) {
        await tx.rfpVendorInvitations.createMany({
          data: vendorIds.map((vendorId) => ({
            rfpSubmissionId: rfpId,
            vendorId,
            status: initialVendorInvitationStatus(status),
            invitationAt: null,
            createdBy: actorId,
            updatedBy: actorId,
          })),
        });
      }
    }

    await tx.rfpEvaluationCriteria.deleteMany({
      where: { rfpSubmissionId: rfpId },
    });
    await tx.rfpDocuments.deleteMany({ where: { rfpSubmissionId: rfpId } });
    await tx.rfpSubmissionResponses.deleteMany({
      where: { rfpSubmissionId: rfpId },
    });

    const criteria = evaluationCriteriaRows(dto.payload);
    if (criteria.length) {
      await tx.rfpEvaluationCriteria.createMany({
        data: criteria.map((row) => ({
          rfpSubmissionId: rfpId,
          ...row,
          createdBy: actorId,
          updatedBy: actorId,
        })),
      });
    }

    const responseRows = mapPayloadToResponseRows(fields, dto.payload, actorId);
    if (responseRows.length) {
      await tx.rfpSubmissionResponses.createMany({
        data: responseRows.map((row) => ({
          ...row,
          rfpSubmissionId: rfpId,
        })),
      });
    }

    const fieldAttachmentIdsByKey = await this.replaceAttachments(
      tx,
      rfpId,
      dto,
      actorId,
    );
    await this.linkFileResponses(
      tx,
      rfpId,
      fields,
      fieldAttachmentIdsByKey,
      actorId,
    );
  }

  private async replaceAttachments(
    tx: Tx,
    rfpId: string,
    dto: SaveRfpFormRequestDto,
    actorId: string,
  ): Promise<Map<string, string[]>> {
    const fieldAttachmentIdsByKey = new Map<string, string[]>();
    const now = new Date();

    const writes = (dto.attachments ?? []).map((attachment) => ({
      kind: ATTACHMENT_KIND.field,
      fieldKey: attachment.fieldKey?.trim() || null,
      fileKey: assertOwnedFileKey(attachment.fileKey),
      originalFileName: attachment.originalFileName ?? null,
      fileType: attachment.contentType ?? null,
      sizeInBytes: attachment.sizeBytes ?? null,
    }));

    const existing = await tx.fileAttachments.findMany({
      where: {
        sourceType: ATTACHMENT_SOURCE_FORM_SUBMISSION,
        sourceId: rfpId,
        kind: ATTACHMENT_KIND.field,
        isActive: true,
      },
      select: { id: true, kind: true, fieldKey: true, fileKey: true },
    });

    const { ordered, deactivateIds } = planAttachmentReuse(existing, writes);

    if (deactivateIds.length) {
      await tx.fileAttachments.updateMany({
        where: { id: { in: deactivateIds } },
        data: { isActive: false, updatedBy: actorId, updatedAt: now },
      });
    }

    let displayOrder = 1;
    for (const step of ordered) {
      let attachmentId: string;
      if (step.action === 'reuse') {
        attachmentId = step.id;
      } else {
        const inserted = await tx.fileAttachments.create({
          data: {
            sourceType: ATTACHMENT_SOURCE_FORM_SUBMISSION,
            sourceId: rfpId,
            kind: ATTACHMENT_KIND.field,
            fieldKey: step.row.fieldKey,
            fileKey: step.row.fileKey,
            originalFileName: step.row.originalFileName ?? null,
            fileType: step.row.fileType ?? null,
            sizeInBytes:
              step.row.sizeInBytes == null
                ? null
                : BigInt(step.row.sizeInBytes),
            createdBy: actorId,
            updatedBy: actorId,
          },
          select: { id: true },
        });
        attachmentId = inserted.id;
      }

      const fieldKey = step.row.fieldKey?.trim() || null;
      if (fieldKey) {
        const list = fieldAttachmentIdsByKey.get(fieldKey) ?? [];
        list.push(attachmentId);
        fieldAttachmentIdsByKey.set(fieldKey, list);
      }

      await tx.rfpDocuments.create({
        data: {
          rfpSubmissionId: rfpId,
          documentName: (
            step.row.originalFileName?.trim() ||
            fieldKey ||
            'document'
          ).slice(0, 255),
          documentType: fieldKey,
          fileId: attachmentId,
          displayOrder,
          uploadedBy: actorId,
          createdBy: actorId,
          updatedBy: actorId,
        },
      });
      displayOrder += 1;
    }

    return fieldAttachmentIdsByKey;
  }

  private async linkFileResponses(
    tx: Tx,
    rfpId: string,
    fields: FieldForMapping[],
    fieldAttachmentIdsByKey: Map<string, string[]>,
    actorId: string,
  ): Promise<void> {
    if (!fieldAttachmentIdsByKey.size) return;
    for (const field of fields) {
      if (field.type !== 'file') continue;
      const key = field.fieldKey?.trim() || field.id;
      const ids = fieldAttachmentIdsByKey.get(key);
      if (!ids?.length) continue;
      await tx.rfpSubmissionResponses.updateMany({
        where: { rfpSubmissionId: rfpId, fieldId: field.id },
        data: {
          valueAttachmentId: ids[0],
          valueText: JSON.stringify(ids),
          updatedBy: actorId,
          updatedAt: new Date(),
        },
      });
    }
  }

  private async loadTemplateFields(
    db: PrismaService | Tx,
    formTemplateId: string,
    requireActive = true,
  ): Promise<FieldForMapping[]> {
    const template = await db.formTemplate.findFirst({
      where: {
        id: formTemplateId,
        ...(requireActive ? { isActive: true } : {}),
      },
      select: {
        id: true,
        status: true,
        formType: { select: { code: true } },
        fields: {
          where: { isActive: true },
          select: {
            id: true,
            type: true,
            fieldKey: true,
            label: true,
            currencyCode: true,
            businessLogic: true,
            inputOptions: {
              where: { isActive: true },
              select: { id: true, optionValue: true },
            },
          },
        },
      },
    });
    if (!template) {
      throw new NotFoundException('Form template not found');
    }
    if (template.formType.code !== RFP_MODULE_PREFIX) {
      throw new BadRequestException('Form template is not an RFP form');
    }
    if (requireActive && template.status !== 'published') {
      throw new BadRequestException('RFP form template is not published');
    }
    return template.fields;
  }

  private async resolveDepartmentId(
    tx: Tx,
    id: string | null,
    required: boolean,
  ): Promise<string | null> {
    if (!id) {
      if (required) {
        throw new BadRequestException('department is required');
      }
      return null;
    }
    const dept = await tx.department.findFirst({
      where: { id, isActive: true },
      select: { id: true },
    });
    if (!dept) {
      throw new BadRequestException('Unknown department');
    }
    return dept.id;
  }

  private async resolveVendorIds(
    tx: Tx,
    ids: string[],
    required: boolean,
  ): Promise<string[]> {
    if (!ids.length) {
      if (required) {
        throw new BadRequestException('vendor is required');
      }
      return [];
    }
    const orgs = await tx.organisations.findMany({
      where: { id: { in: ids }, isActive: true },
      select: { id: true },
    });
    const valid = new Set(orgs.map((org) => org.id));
    const kept = ids.filter((id) => valid.has(id));
    if (required && !kept.length) {
      throw new BadRequestException('vendor is required');
    }
    return kept;
  }

  async getHistory(actorId: string, rfpId: string) {
    const rfp = await this.db.rfpSubmissions.findFirst({
      where: { id: rfpId, isActive: true },
      select: { id: true },
    });

    if (!rfp) {
      throw new NotFoundException('RFP not found');
    }

    return loadRfpActivityHistory(this.db, rfpId);
  }

  /** Proposal activity history for one vendor on an RFP (same shape as RFP history). */
  async getVendorProposalHistory(
    rfpId: string,
    vendorId: string,
    session: UserSession,
  ) {
    const actorId = await resolveActorProfileId(this.db, session);
    const actorOrg = await this.db.organisations.findFirst({
      where: { linkedUserProfileId: actorId, isActive: true },
      select: { id: true },
    });
    if (actorOrg?.id && actorOrg.id !== vendorId) {
      throw new ForbiddenException(
        'You can only view your own proposal history.',
      );
    }

    const rfp = await this.db.rfpSubmissions.findFirst({
      where: { id: rfpId, isActive: true },
      select: { id: true },
    });
    if (!rfp) {
      throw new NotFoundException('RFP not found');
    }

    const proposal = await this.db.proposalSubmissions.findFirst({
      where: {
        rfpSubmissionId: rfpId,
        vendorId,
        isActive: true,
      },
      select: { id: true },
    });
    if (!proposal) {
      throw new NotFoundException(
        'Proposal not found for this vendor on the RFP',
      );
    }

    return this.db.$queryRaw`
      SELECT * FROM forms.get_proposal_evaluation_audit_history(${rfpId}::uuid, ${vendorId}::uuid)
    `;
  }
}

function toQuestionInput(row: {
  id: string;
  questionText: string | null;
  responseText: string | null;
  createdAt: Date | null;
  updatedAt: Date | null;
  vendorId: string | null;
  subject?: string | null;
  organisations: { id: string; organisationName: string } | null;
  documentCategories?: { id: string; code: string; name: string } | null;
}): ClarificationRowInput {
  return {
    id: row.id,
    questionText: row.questionText,
    responseText: row.responseText,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    vendorId: row.vendorId ?? row.organisations?.id ?? null,
    vendorName: row.organisations?.organisationName ?? null,
    subject: row.subject,
    categoryId: row.documentCategories?.id ?? null,
    categoryCode: row.documentCategories?.code ?? null,
    categoryName: row.documentCategories?.name ?? null,
  };
}

function toClarificationApprovalOptions(
  approvals: Array<{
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
    witnessEsignEnabled: boolean;
    approveCommentsRequired: boolean;
    approveQuestionairePopup: boolean;
    approveQuestionnaireFormTemplateId: string | null;
    rejectCommentsRequired: boolean;
    rejectQuestionnairePopup: boolean;
    rejectQuestionnaireFormTemplateId: string | null;
    referbackCommentsRequired: boolean;
    groupApprovalResolution: string | null;
    envelopeId: string | null;
    workflowLevelId: string;
    workflowLevels: {
      levelOrder: number;
      delegationApproval: boolean;
    } | null;
  }>,
  submissionId: string,
): PendingApprovalOptions[] {
  return approvals.map((a) => ({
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
    workflowLevelId: a.workflowLevelId,
    submissionId,
    setupLevelOrder: a.workflowLevels?.levelOrder ?? null,
    delegationEnabled: a.workflowLevels?.delegationApproval ?? false,
  }));
}
