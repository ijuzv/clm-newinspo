import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import {
  asEvidence,
  buildScorecard,
} from '../../proposal-assessment/ai-scorecard.js';
import { SUBMISSION_APPROVAL_STATUS } from '@clm/workflow';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { ActorPermissionsService } from '../../common/actor-permissions.service.js';
import { PROFILE_DELEGATION, ROLE_CODES } from '../../common/constants.js';
import {
  computeCompleteStepAccess,
  effectiveDelegationCanAct,
  findLowestPendingApprovalRow,
  findPendingApprovalForActorWithDelegation,
  hasActorExhaustedDelegationSlots,
  loadAdminDelegatorBuckets,
  resolveDelegationAccess,
} from '../../delegation/delegation.access.js';
import { buildDelegationContext } from '../../delegation/delegation.resolver.js';
import type { DelegationContext } from '../../delegation/delegation.types.js';
import type { PendingApprovalOptions } from '../../form-detail/mappers/actions.builder.js';
import {
  hasSlotSubsetVote,
  isGroupQuorumMode,
} from '../../form-actions/form-action-engine/segments/group-resolution.js';
import {
  responseRowToValue,
  toDisplayValue,
} from '../../form-detail/mappers/response-value.mapper.js';
import { FORM_RESPONSE_VALUE_SELECT } from '../../form-detail/mappers/response-row.select.js';
import type { ActorBucket } from '../../form-detail/tab-access/tab-access.js';
import {
  ATTACHMENT_KIND,
  ATTACHMENT_SOURCE_FORM_SUBMISSION,
  mapAttachmentsWithDownloadUrls,
} from '../../form-submissions/file-attachments.helper.js';
import {
  getObjectBytes,
  presignDownloadUrlsByFileKey,
} from '../../common/s3-presign.helper.js';
import {
  createProposalAttachmentsArchive,
  type ProposalAttachmentZipEntry,
} from '../../proposals/proposal-attachments-zip.js';
import {
  humanizeRfpZipFieldKey,
  rfpAttachmentsZipFileName,
  RFP_ZIP_FOLDER,
} from './rfp-attachments-zip.js';
import {
  buildPageWarningFromMap,
  resolveClarificationWarnings,
} from '../../proposal-evaluation/clarification-warning.js';
import { CLARIFICATION_STATUS } from '../../proposal-evaluation/proposal-evaluation.constants.js';
import { RFP_STATUS } from '../rfp-status.js';
import { dateOnlyIso } from '../rfp-deadline.js';
import {
  addClarificationTally,
  EMPTY_CLARIFICATION_COUNTS,
  isClarificationAnswered,
  isProposalClarificationAnswered,
} from '../rfp-clarifications.js';
import {
  buildEvaluationSummary,
  findPendingSharedEvalApproval,
  viewerRecommendationAtPending,
  type EvalApprovalRowForSummary,
} from './evaluation-summary.js';
import {
  buildEvaluationComparisonProposals,
  isComparisonEligibleProposalStatus,
  type EvalComparisonPeaRow,
} from './evaluation-comparison.js';
import { assembleRfpDetailFields } from './assemble-fields.js';
import {
  applyProposalSelectGate,
  buildRfpDetailActions,
  canViewEvaluationComparison,
  findLowestPendingEval,
  isActorFinalEvalApproverInBucket,
  proposalEvalActionFlags,
} from './actions.js';
import { PROPOSAL_STATUS } from '../../proposal-evaluation/proposal-evaluation.constants.js';
import {
  isProposalEvaluable,
  isRfpProposalRowViewable,
} from '../../proposal-evaluation/proposal-status.helpers.js';
import { toRfpTypedDetail } from './to-typed.js';
import {
  isRfpDetailTabType,
  RFP_DETAIL_TAB_TYPES,
} from './constants/tab-types.js';
import type {
  GetEvaluationComparisonResponseDto,
  GetRfpFormDetailResponseDto,
} from './dto/index.js';
import { loadRfpActivityHistory } from './load-rfp-activity.js';
import { resolveRfpLookupNames } from './resolve-lookups.js';
import { resolveRfpApprovedListAccess } from './rfp-approved-access.js';
import {
  assertRfpTabRecordAccess,
  type ApprovalRowForAccess,
} from './tab-access.js';
import { buildVendorSummary } from './vendor-summary.js';
import { buildRfpWorkflowSteps } from './workflow-steps.js';
import { mapLinkedContractSubmission } from './map-linked-contract-submission.js';
import { resolveActorProfileId } from '../../user-management/common/actor.js';
import { resolveInviteVendorWarning } from './invite-vendor-access.js';
import { resolveEvaluationStartAccess } from './evaluation-start-access.js';

const ORG_VENDOR_CONTACT_SELECT = {
  id: true,
  logoId: true,
  organisationName: true,
  email: true,
  contactPersonName: true,
  fileAttachments: { select: { fileKey: true, isActive: true } },
} as const;

type OrgLogoSource = {
  id: string;
  logoId?: string | null;
  fileAttachments?: { fileKey: string; isActive: boolean } | null;
};

/** Presigned S3 download URLs keyed by organisation id (null when no logo). */
async function resolvePresignedLogoUrlsByOrgId(
  db: PrismaService,
  orgs: Array<OrgLogoSource | null | undefined>,
): Promise<Map<string, string | null>> {
  const fileKeyByOrgId = new Map<string, string>();
  const logoIdsToFetch = new Set<string>();

  for (const org of orgs) {
    if (!org) continue;
    const fromRelation =
      org.fileAttachments?.isActive !== false
        ? org.fileAttachments?.fileKey?.trim()
        : null;
    if (fromRelation) {
      fileKeyByOrgId.set(org.id, fromRelation);
    } else if (org.logoId) {
      logoIdsToFetch.add(org.logoId);
    }
  }

  if (logoIdsToFetch.size > 0) {
    const attachments = await db.fileAttachments.findMany({
      where: { id: { in: [...logoIdsToFetch] }, isActive: true },
      select: { id: true, fileKey: true },
    });
    const fileKeyByLogoId = new Map(
      attachments.map((row) => [row.id, row.fileKey.trim()] as const),
    );
    for (const org of orgs) {
      if (!org || fileKeyByOrgId.has(org.id) || !org.logoId) continue;
      const fileKey = fileKeyByLogoId.get(org.logoId);
      if (fileKey) {
        fileKeyByOrgId.set(org.id, fileKey);
      }
    }
  }

  const presignedByFileKey = await presignDownloadUrlsByFileKey(
    fileKeyByOrgId.values(),
  );

  const result = new Map<string, string | null>();
  for (const [orgId, fileKey] of fileKeyByOrgId) {
    result.set(orgId, presignedByFileKey.get(fileKey) ?? null);
  }
  return result;
}

@Injectable()
export class RfpDetailService {
  constructor(
    private readonly db: PrismaService,
    private readonly actorPermissions: ActorPermissionsService,
  ) {}

  async getById(
    id: string,
    tabTypeRaw: string | undefined,
    session: UserSession,
  ): Promise<GetRfpFormDetailResponseDto> {
    if (!isRfpDetailTabType(tabTypeRaw)) {
      throw new BadRequestException(
        'tabType is required and must be a valid RFP tab component code',
      );
    }
    const tabType = tabTypeRaw;

    const actor = await this.resolveActorBucket(session);
    const vendorOrg = await this.db.organisations.findFirst({
      where: { linkedUserProfileId: actor.profileId, isActive: true },
      select: { id: true },
    });
    const isVendor = vendorOrg != null;
    const { permissions, isAdmin } =
      await this.actorPermissions.resolveForProfile(actor.profileId);
    const effectiveAdmin = isAdmin || actor.isAdmin;
    if (!permissions.includes(tabType)) {
      throw new ForbiddenException('No permission for this RFP tab');
    }

    const row = await this.db.rfpSubmissions.findFirst({
      where: { id, isActive: true },
      include: {
        rfpCategoryOption: { select: { name: true } },
        userProfiles_rfpSubmissions_createdByTouserProfiles: {
          select: {
            id: true,
            primaryManagerId: true,
            secondaryManagerId: true,
          },
        },
        rfpSubmissionResponses: {
          select: FORM_RESPONSE_VALUE_SELECT,
        },
        rfpVendorInvitations: {
          where: { isActive: true },
          include: {
            organisations: {
              select: {
                organisationCode: true,
                ...ORG_VENDOR_CONTACT_SELECT,
              },
            },
          },
        },
        rfpEvaluationCriteria: {
          where: { isActive: true },
          orderBy: { createdAt: 'asc' },
        },
        rfpDocuments: {
          where: { isActive: true },
          orderBy: { displayOrder: 'asc' },
          select: { fileId: true, displayOrder: true },
        },
        submissionApprovals: {
          where: { isActive: true },
          include: {
            workflowLevels: {
              select: {
                levelOrder: true,
                delegationApproval: true,
                approverType: true,
                roles: { select: { name: true } },
              },
            },
            roles: { select: { name: true } },
            submissionQuestionnaires: {
              where: { isActive: true },
              include: {
                formFields: {
                  select: { fieldKey: true, label: true, type: true },
                },
                formFieldInputOptions: { select: { optionValue: true } },
              },
            },
          },
        },
      },
    });
    if (!row) {
      throw new NotFoundException('RFP submission not found');
    }
    if (!row.rfpTemplateId) {
      throw new BadRequestException('RFP is missing a form template');
    }

    const createdByProfile =
      row.userProfiles_rfpSubmissions_createdByTouserProfiles;
    const requestorManagers = createdByProfile
      ? {
          primaryManagerId: createdByProfile.primaryManagerId,
          secondaryManagerId: createdByProfile.secondaryManagerId,
        }
      : null;

    const rfpApprovals = row.submissionApprovals.filter(
      (a) => a.isProposalEvaluation !== true,
    );
    const evalApprovals = row.submissionApprovals.filter(
      (a) => a.isProposalEvaluation === true,
    );
    const approvalRows = toPendingApprovalOptions(rfpApprovals, row.id);
    const evalApprovalRows = toPendingApprovalOptions(evalApprovals, row.id);

    const actorWithAdmin = { ...actor, isAdmin: effectiveAdmin };
    const ctxByApprovalId = await this.buildDelegationMaps(
      approvalRows.filter(
        (r) => r.approvalStatus === SUBMISSION_APPROVAL_STATUS.PENDING,
      ),
      requestorManagers,
    );
    const evalCtxByApprovalId = await this.buildDelegationMaps(
      evalApprovalRows.filter(
        (r) => r.approvalStatus === SUBMISSION_APPROVAL_STATUS.PENDING,
      ),
      requestorManagers,
    );

    const rfpStatus = row.rfpStatus ?? '';
    const bucketRows =
      rfpStatus === RFP_STATUS.UNDER_EVALUATION
        ? evalApprovalRows
        : approvalRows;
    const bucketCtx =
      rfpStatus === RFP_STATUS.UNDER_EVALUATION
        ? evalCtxByApprovalId
        : ctxByApprovalId;
    const pendingInBucket =
      findPendingApprovalForActorWithDelegation(
        bucketRows,
        actorWithAdmin,
        requestorManagers,
        bucketCtx,
      ) != null;

    const currentPending = findLowestPendingApprovalRow(bucketRows);
    const completeStepAccess = computeCompleteStepAccess({
      isAdmin: effectiveAdmin,
      hasDelegateUserRole: actorWithAdmin.hasDelegateUserRole ?? false,
      adminDelegatorIds: actor.adminDelegatorIds ?? [],
      adminBuckets: actor.adminDelegatorBuckets ?? [],
      currentPending,
      delegateActor: actorWithAdmin,
      requestorManagers,
      ctxByApprovalId: bucketCtx,
    });

    let accessApprovals: ApprovalRowForAccess[] = bucketRows;
    let actorHasSubsetApproval: boolean | undefined;
    if (tabType === RFP_DETAIL_TAB_TYPES.APPROVED_LIST) {
      const approvedAccess = await resolveRfpApprovedListAccess(this.db, {
        rfpSubmissionId: row.id,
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
      createdBy: row.createdBy,
      submissionDepartmentId: row.department,
      rfpStatus,
      approvals: accessApprovals,
      requestorManagers,
      actorHasSubsetApproval,
      pendingApprovalInBucket: pendingInBucket,
      delegateAdminTabBypass: completeStepAccess.delegateAdminTabBypass,
    });

    const pendingForActor = findPendingApprovalForActorWithDelegation(
      approvalRows,
      actorWithAdmin,
      requestorManagers,
      ctxByApprovalId,
    );
    let actorAlreadyVotedOnPendingLevel = false;
    let delegationCanActOverride: boolean | undefined;
    if (pendingForActor) {
      const pendingRow = approvalRows.find((r) => r.id === pendingForActor.id);
      const delegationEnabled = pendingForActor.delegationEnabled ?? false;
      const ctx = delegationEnabled
        ? (ctxByApprovalId.get(pendingForActor.id) ?? null)
        : null;

      if (delegationEnabled && ctx) {
        actorAlreadyVotedOnPendingLevel = hasActorExhaustedDelegationSlots(
          ctx,
          actorWithAdmin,
        );
        const access = resolveDelegationAccess({
          approval: {
            id: pendingForActor.id,
            submissionId: pendingRow?.submissionId ?? row.id,
            rfpSubmissionId: row.id,
            workflowLevelId: pendingRow?.workflowLevelId ?? '',
            roleId: pendingForActor.roleId,
            departmentId: pendingForActor.departmentId,
            userId: pendingForActor.userId,
            delegateUserId: pendingForActor.delegateUserId,
            approvalStatus: pendingForActor.approvalStatus,
            isReportingManager: pendingForActor.isReportingManager,
            groupApprovalResolution:
              pendingRow?.groupApprovalResolution ?? null,
          },
          actor: {
            profileId: actorWithAdmin.profileId,
            roleIds: actorWithAdmin.roleIds,
            departmentIds: actorWithAdmin.departmentIds,
            hasDelegateUserRole: actorWithAdmin.hasDelegateUserRole ?? false,
          },
          requestorManagers,
          delegationEnabled: true,
          ctx,
        });
        delegationCanActOverride = effectiveDelegationCanAct(
          access,
          effectiveAdmin,
        );
      } else if (
        pendingRow?.workflowLevelId &&
        isGroupQuorumMode(pendingRow.groupApprovalResolution)
      ) {
        actorAlreadyVotedOnPendingLevel = await hasSlotSubsetVote(this.db, {
          rfpSubmissionId: row.id,
          workflowLevelId: pendingRow.workflowLevelId,
          slotOwnerId: actorWithAdmin.profileId,
        });
      }
    }

    const needsProposalEvalFanout = rfpStatus === RFP_STATUS.UNDER_EVALUATION;

    const [
      template,
      proposals,
      attachmentRows,
      activity,
      vendorQuestions,
      evalClarifications,
      proposalEvalRows,
      linkedContractSubmission,
    ] = await Promise.all([
      this.db.formTemplate.findFirst({
        where: { id: row.rfpTemplateId },
        select: {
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
      }),
      this.db.proposalSubmissions.findMany({
        where: {
          rfpSubmissionId: id,
          isActive: true,
          // My Request: hide vendor-only stubs (open/draft) from the proposals table.
          ...(tabType === RFP_DETAIL_TAB_TYPES.MY_REQUEST
            ? {
                status: {
                  notIn: [PROPOSAL_STATUS.DRAFT, PROPOSAL_STATUS.OPEN],
                },
              }
            : {}),
        },
        select: {
          id: true,
          vendorId: true,
          proposalAmount: true,
          submittedDate: true,
          withdrawDate: true,
          declinedDate: true,
          status: true,
          organisations: { select: ORG_VENDOR_CONTACT_SELECT },
        },
      }),
      this.db.fileAttachments.findMany({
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
      }),
      loadRfpActivityHistory(this.db, id),
      this.db.rfpVendorQuestions.findMany({
        where: { rfpSubmissionId: id, isActive: true },
        select: { vendorId: true, responseText: true },
      }),
      this.db.proposalClarifications.findMany({
        where: {
          proposalSubmissions: { rfpSubmissionId: id, isActive: true },
        },
        select: {
          proposalSubmissionId: true,
          vendorResponse: true,
          status: true,
          closedAt: true,
        },
      }),
      needsProposalEvalFanout
        ? this.db.proposalEvaluationApproval.findMany({
            where: { rfpSubmissionId: id, isActive: true },
            select: {
              proposalSubmissionId: true,
              submissionApprovalId: true,
              evaluatorID: true,
              recommendation: true,
              proposalEvaluationScores: {
                where: { isActive: true },
                select: { score: true, weight: true },
              },
              userProfiles_proposalEvaluationApproval_evaluatorIDTouserProfiles:
                {
                  select: { firstName: true, lastName: true },
                },
              submissionApprovals: {
                select: { isFinalApprover: true },
              },
            },
          })
        : Promise.resolve([]),
      this.db.formSubmission.findFirst({
        where: { rfpSubmissionId: id },
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          formSubmissionsCode: true,
          status: true,
          isActive: true,
          createdAt: true,
          contractStartDate: true,
          contractEndDate: true,
          budgetCurrency: true,
          budgetValue: true,
          requestorName: true,
          departmentId: true,
          formTemplate: { select: { title: true } },
          vendor: {
            select: { organisationName: true, organisationCode: true },
          },
          createdByProfile: {
            select: { firstName: true, lastName: true },
          },
        },
      }),
    ]);
    if (!template) {
      throw new NotFoundException('Form template not found');
    }

    const lookupNameByFieldId = await resolveRfpLookupNames(
      this.db,
      template.fields,
      row.rfpSubmissionResponses,
    );
    const { details, headerFields } = assembleRfpDetailFields(
      template.fields,
      row.rfpSubmissionResponses,
      lookupNameByFieldId,
    );
    if (row.rfpCategoryOption?.name) {
      const categoryDetail = details.find(
        (field) => field.fieldKey === 'rfp_category',
      );
      if (categoryDetail) {
        categoryDetail.value = row.rfpCategoryOption.name;
        categoryDetail.displayValue = row.rfpCategoryOption.name;
      }
    }

    const orderByFileId = new Map(
      row.rfpDocuments.map((d) => [d.fileId, d.displayOrder ?? 0]),
    );
    const sortedAttachments = [...attachmentRows].sort((a, b) => {
      const ao = orderByFileId.get(a.id) ?? Number.MAX_SAFE_INTEGER;
      const bo = orderByFileId.get(b.id) ?? Number.MAX_SAFE_INTEGER;
      return ao - bo;
    });
    const attachments = await mapAttachmentsWithDownloadUrls(sortedAttachments);

    const vendorQuestionCounts = new Map<
      string,
      { unanswered: number; answered: number }
    >();
    for (const q of vendorQuestions) {
      addClarificationTally(
        vendorQuestionCounts,
        q.vendorId,
        isClarificationAnswered(q.responseText),
      );
    }
    const proposalClarificationCounts = new Map<
      string,
      { unanswered: number; answered: number }
    >();
    for (const c of evalClarifications) {
      addClarificationTally(
        proposalClarificationCounts,
        c.proposalSubmissionId,
        isProposalClarificationAnswered(c),
      );
    }

    const openClarificationProposalIds = new Set<string>();
    const closedAtByProposalId = new Map<string, Date | null>();
    for (const c of evalClarifications) {
      if (c.status !== CLARIFICATION_STATUS.OPEN) continue;
      openClarificationProposalIds.add(c.proposalSubmissionId);
      closedAtByProposalId.set(c.proposalSubmissionId, c.closedAt ?? null);
    }
    const closedAtByVendorId = new Map(
      row.rfpVendorInvitations.map(
        (inv) => [inv.vendorId, inv.clarificationEndDate] as const,
      ),
    );
    const clarificationWarnings = resolveClarificationWarnings({
      proposals: proposals.map((p) => ({
        proposalId: p.id,
        vendorId: p.vendorId ?? '',
        vendorName: p.organisations?.organisationName ?? null,
        status: p.status,
      })),
      openClarificationProposalIds,
      closedAtByProposalId,
      closedAtByVendorId,
    });
    const { isWarning, warningMessage } = buildPageWarningFromMap(
      clarificationWarnings,
    );

    const logoUrlByOrgId = await resolvePresignedLogoUrlsByOrgId(this.db, [
      ...row.rfpVendorInvitations.map((invite) => invite.organisations),
      ...proposals.map((p) => p.organisations),
    ]);

    const invitations = row.rfpVendorInvitations.map((invite) => ({
      id: invite.id,
      vendorId: invite.vendorId,
      name: invite.organisations.organisationName,
      code: invite.organisations.organisationCode,
      logoUrl: logoUrlByOrgId.get(invite.organisations.id) ?? null,
      contactPersonName: invite.organisations.contactPersonName ?? null,
      email: invite.organisations.email ?? null,
      invitationStatus: invite.status ?? null,
      viewedAt: isoOrNull(invite.viewedAt),
      respondedAt: isoOrNull(invite.respondedAt),
      declinedAt: isoOrNull(invite.declinedAt),
      invitationAt: isoOrNull(invite.invitationAt),
      expiredAt: isoOrNull(invite.expiredAt),
      clarifications: {
        ...(vendorQuestionCounts.get(invite.vendorId) ??
          EMPTY_CLARIFICATION_COUNTS),
      },
    }));
    const evalApprovalsForFlags = row.submissionApprovals.map((a) => ({
      id: a.id,
      approvalStatus: a.approvalStatus,
      levelOrder: a.levelOrder,
      isFinalApprover: a.isFinalApprover,
      isProposalEvaluation: a.isProposalEvaluation,
      roleId: a.roleId,
      userId: a.userId,
      delegateUserId: a.delegateUserId,
      departmentId: a.departmentId,
      isReportingManager: a.isReportingManager,
    }));
    const pendingSharedEval = findPendingSharedEvalApproval(
      row.submissionApprovals,
      SUBMISSION_APPROVAL_STATUS.PENDING,
    );
    const evalRowsForSummary: EvalApprovalRowForSummary[] =
      proposalEvalRows.map((r) => {
        const profile =
          r.userProfiles_proposalEvaluationApproval_evaluatorIDTouserProfiles;
        const name = profile
          ? `${profile.firstName} ${profile.lastName}`.trim()
          : null;
        return {
          proposalSubmissionId: r.proposalSubmissionId,
          submissionApprovalId: r.submissionApprovalId,
          evaluatorID: r.evaluatorID,
          recommendation: r.recommendation ?? null,
          proposalEvaluationScores: r.proposalEvaluationScores,
          evaluatorName: name || null,
          isFinalApprover: r.submissionApprovals?.isFinalApprover === true,
        };
      });
    const nonFinalLevelCount = new Set(
      row.submissionApprovals
        .filter(
          (a) => a.isProposalEvaluation === true && a.isFinalApprover !== true,
        )
        .map((a) => a.id),
    ).size;
    const aiScoreByProposal = await this.loadAiScoreByProposal(
      row.id,
      row.rfpEvaluationCriteria.map((criterion) => ({
        id: criterion.id,
        name: criterion.criteriaName,
        weight: criterion.weight,
      })),
    );
    const proposalList = proposals.map((p) => {
      const withdrawn = p.status === PROPOSAL_STATUS.WITHDRAWN;
      const flags = proposalEvalActionFlags({
        actor: actorWithAdmin,
        requestorManagers,
        pending: findLowestPendingEval(evalApprovalsForFlags, p.id),
        tabType,
        rfpStatus,
        evalCtxByApprovalId,
      });
      const viewerEval = viewerRecommendationAtPending({
        rows: evalRowsForSummary,
        proposalId: p.id,
        pendingApprovalId: pendingSharedEval?.id ?? null,
        viewerProfileId: actorWithAdmin.profileId,
      });
      return {
        id: p.id,
        vendorId: p.vendorId,
        name: p.organisations?.organisationName ?? null,
        logoUrl: p.organisations
          ? (logoUrlByOrgId.get(p.organisations.id) ?? null)
          : null,
        contactPersonName: p.organisations?.contactPersonName ?? null,
        email: p.organisations?.email ?? null,
        proposalAmount:
          p.proposalAmount != null ? p.proposalAmount.toString() : null,
        submittedDate: p.submittedDate ? dateOnlyIso(p.submittedDate) : null,
        withdrawDate: p.withdrawDate ? dateOnlyIso(p.withdrawDate) : null,
        declinedDate: p.declinedDate ? dateOnlyIso(p.declinedDate) : null,
        proposalStatus: p.status ?? null,
        clarifications: {
          ...(proposalClarificationCounts.get(p.id) ??
            EMPTY_CLARIFICATION_COUNTS),
        },
        canEvaluate:
          isProposalEvaluable(p.status) && !withdrawn && flags.canEvaluate,
        canSelectProposal: withdrawn
          ? false
          : applyProposalSelectGate(p.status, flags.canSelectProposal),
        isView: isRfpProposalRowViewable(rfpStatus, p.status),
        recommendation: viewerEval.recommendation,
        myScore: viewerEval.myScore,
        aiScore: aiScoreByProposal.get(p.id)?.score ?? null,
        aiScoreStatus: aiScoreByProposal.get(p.id)?.status ?? null,
      };
    });
    const evaluationSummary =
      pendingSharedEval?.isFinalApprover === true
        ? buildEvaluationSummary({
            proposals: proposals.map((p) => ({
              id: p.id,
              vendorId: p.vendorId,
              vendorName: p.organisations?.organisationName ?? null,
            })),
            rows: evalRowsForSummary,
            nonFinalLevelCount,
          })
        : null;
    const vendorSummary = buildVendorSummary(
      row.rfpVendorInvitations,
      proposals,
    );

    const evaluationCriteria = row.rfpEvaluationCriteria.map((c) => ({
      id: c.id,
      criteria: c.criteriaName,
      description: c.description,
      weight: c.weight,
      score: c.maximumScore,
    }));

    const workflowApprovals = row.submissionApprovals.map((a) => ({
      id: a.id,
      levelOrder: a.levelOrder,
      approvalStatus: a.approvalStatus,
      isFinalApprover: a.isFinalApprover,
      roleName: a.workflowLevels?.roles?.name ?? a.roles?.name ?? null,
      isProposalEvaluation: a.isProposalEvaluation,
    }));
    const workflow = {
      steps: buildRfpWorkflowSteps({
        rfpStatus: row.rfpStatus ?? '',
        submissionStartDate: row.submissionStartDate,
        rfpApprovals: workflowApprovals.filter(
          (a) => a.isProposalEvaluation !== true,
        ),
        evaluationApprovals: workflowApprovals.filter(
          (a) => a.isProposalEvaluation === true,
        ),
      }),
    };

    const sortedRfpApprovals = [...rfpApprovals].sort(
      (a, b) => a.levelOrder - b.levelOrder,
    );
    const questionnaires = sortedRfpApprovals
      .filter((a) => a.submissionQuestionnaires.length > 0)
      .flatMap((a) => {
        const byTemplate = new Map<string, typeof a.submissionQuestionnaires>();
        for (const q of a.submissionQuestionnaires) {
          const list = byTemplate.get(q.formTemplateId) ?? [];
          list.push(q);
          byTemplate.set(q.formTemplateId, list);
        }
        return [...byTemplate.entries()].map(([formTemplateId, qrows]) => ({
          approvalId: a.id,
          approvalStatus: a.approvalStatus,
          levelOrder: a.levelOrder,
          setupLevelOrder: a.workflowLevels?.levelOrder ?? null,
          formTemplateId,
          fields: qrows.map((q) => {
            const value = responseRowToValue({
              ...q,
              optionLabel: q.formFieldInputOptions?.optionValue ?? null,
            });
            return {
              fieldKey: q.formFields?.fieldKey ?? null,
              label: q.formFields?.label ?? null,
              type: q.formFields?.type ?? null,
              value,
              displayValue: toDisplayValue(value),
            };
          }),
        }));
      });

    const actions = buildRfpDetailActions({
      tabType,
      rfpStatus: row.rfpStatus ?? '',
      isWorkflowApprovalMapped: row.isWorkflowApprovalMapped,
      actor: actorWithAdmin,
      createdBy: row.createdBy,
      approvals: approvalRows,
      requestorManagers,
      actorAlreadyVotedOnPendingLevel,
      delegationCanActOverride,
      ctxByApprovalId,
      completeStepAllowed: completeStepAccess.completeStepAllowed,
      isFinalApprover: isActorFinalEvalApproverInBucket({
        actor: actorWithAdmin,
        requestorManagers,
        evalCtxByApprovalId: evalCtxByApprovalId,
        rfpStatus: row.rfpStatus ?? '',
        pendingEval: pendingSharedEval
          ? {
              id: pendingSharedEval.id,
              roleId: pendingSharedEval.roleId,
              userId: pendingSharedEval.userId,
              departmentId: pendingSharedEval.departmentId,
              isReportingManager: pendingSharedEval.isReportingManager,
              delegateUserId: pendingSharedEval.delegateUserId,
              approvalStatus: pendingSharedEval.approvalStatus,
              levelOrder: pendingSharedEval.levelOrder,
              isFinalApprover: pendingSharedEval.isFinalApprover,
              isProposalEvaluation: pendingSharedEval.isProposalEvaluation,
            }
          : null,
      }),
      evalCtxByApprovalId: evalCtxByApprovalId,
      pendingEval: pendingSharedEval
        ? {
            id: pendingSharedEval.id,
            roleId: pendingSharedEval.roleId,
            userId: pendingSharedEval.userId,
            departmentId: pendingSharedEval.departmentId,
            isReportingManager: pendingSharedEval.isReportingManager,
            delegateUserId: pendingSharedEval.delegateUserId,
            approvalStatus: pendingSharedEval.approvalStatus,
            levelOrder: pendingSharedEval.levelOrder,
            isFinalApprover: pendingSharedEval.isFinalApprover,
            isProposalEvaluation: pendingSharedEval.isProposalEvaluation,
          }
        : null,
      isVendor,
      hasUnderReviewProposal: proposals.some(
        (p) => p.status === PROPOSAL_STATUS.UNDER_REVIEW,
      ),
    });
    actions.hasContractSubmission = linkedContractSubmission != null;
    const linkedDept = linkedContractSubmission?.departmentId
      ? await this.db.department.findFirst({
          where: { id: linkedContractSubmission.departmentId },
          select: { name: true, code: true },
        })
      : null;
    const contractSubmission = linkedContractSubmission
      ? mapLinkedContractSubmission({
          ...linkedContractSubmission,
          departments: linkedDept,
        })
      : null;
    const inviteVendorInfo = resolveInviteVendorWarning({
      tabType,
      actorProfileId: actorWithAdmin.profileId,
      createdBy: row.createdBy,
      rfpStatus: row.rfpStatus,
      submissionStartDate: row.submissionStartDate,
      submissionDeadline: row.submissionDeadline,
      publishedAt: row.updatedAt,
      invitationStatuses: row.rfpVendorInvitations.map(
        (invite) => invite.status,
      ),
    });
    const evaluationStartInfo = resolveEvaluationStartAccess({
      tabType,
      actorProfileId: actorWithAdmin.profileId,
      createdBy: row.createdBy,
      rfpStatus: row.rfpStatus,
      proposalStatuses: proposals.map((p) => p.status),
      invitations: row.rfpVendorInvitations.map((invite) => ({
        name: invite.organisations.organisationName,
        status: invite.status,
      })),
    });

    return {
      id: row.id,
      rfpNumber: row.rfpNumber,
      name: row.rfpName,
      status: row.rfpStatus ?? '',
      canInviteVendor: inviteVendorInfo.canInviteVendor,
      isInviteVendorWarning: inviteVendorInfo.isInviteVendorWarning,
      inviteVendorWarningMessage: inviteVendorInfo.inviteVendorWarningMessage,
      canStartEvaluationWorkflow:
        evaluationStartInfo.canStartEvaluationWorkflow,
      isEvaluationWorkflowWarning:
        evaluationStartInfo.isEvaluationWorkflowWarning,
      evaluationWorkflowWarningMessage:
        evaluationStartInfo.evaluationWorkflowWarningMessage,
      isWarning,
      warningMessage,
      formTemplateId: row.rfpTemplateId,
      ...toRfpTypedDetail({
        ...row,
        rfpCategory: row.rfpCategoryOption?.name ?? row.rfpCategory,
      }),
      details,
      headerFields,
      invitations,
      proposals: proposalList,
      evaluationSummary,
      vendorSummary,
      evaluationCriteria,
      attachments: attachments.map((a) => ({
        id: a.id,
        kind: a.kind,
        fieldKey: a.fieldKey,
        originalFileName: a.originalFileName,
        downloadUrl: a.downloadUrl,
      })),
      workflow,
      activity,
      questionnaires,
      actions,
      contractSubmission,
    };
  }

  async getEvaluationComparison(
    id: string,
    tabTypeRaw: string | undefined,
    session: UserSession,
  ): Promise<GetEvaluationComparisonResponseDto> {
    if (!isRfpDetailTabType(tabTypeRaw)) {
      throw new BadRequestException(
        'tabType is required and must be a valid RFP tab component code',
      );
    }
    const tabType = tabTypeRaw;

    const actor = await this.resolveActorBucket(session);
    const { permissions, isAdmin } =
      await this.actorPermissions.resolveForProfile(actor.profileId);
    const effectiveAdmin = isAdmin || actor.isAdmin;
    if (!permissions.includes(tabType)) {
      throw new ForbiddenException('No permission for this RFP tab');
    }

    const row = await this.db.rfpSubmissions.findFirst({
      where: { id, isActive: true },
      select: {
        id: true,
        rfpStatus: true,
        createdBy: true,
        userProfiles_rfpSubmissions_createdByTouserProfiles: {
          select: {
            primaryManagerId: true,
            secondaryManagerId: true,
          },
        },
        submissionApprovals: {
          where: { isActive: true, isProposalEvaluation: true },
          include: {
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
    if (!row) {
      throw new NotFoundException('RFP submission not found');
    }

    const createdByProfile =
      row.userProfiles_rfpSubmissions_createdByTouserProfiles;
    const requestorManagers = createdByProfile
      ? {
          primaryManagerId: createdByProfile.primaryManagerId,
          secondaryManagerId: createdByProfile.secondaryManagerId,
        }
      : null;

    const evalApprovalRows = toPendingApprovalOptions(
      row.submissionApprovals,
      row.id,
    );
    const actorWithAdmin = { ...actor, isAdmin: effectiveAdmin };
    const evalCtxByApprovalId = await this.buildDelegationMaps(
      evalApprovalRows.filter(
        (r) => r.approvalStatus === SUBMISSION_APPROVAL_STATUS.PENDING,
      ),
      requestorManagers,
    );

    const pendingSharedEval = findPendingSharedEvalApproval(
      row.submissionApprovals,
      SUBMISSION_APPROVAL_STATUS.PENDING,
    );
    const pendingEval = pendingSharedEval
      ? {
          id: pendingSharedEval.id,
          roleId: pendingSharedEval.roleId,
          userId: pendingSharedEval.userId,
          departmentId: pendingSharedEval.departmentId,
          isReportingManager: pendingSharedEval.isReportingManager,
          delegateUserId: pendingSharedEval.delegateUserId,
          approvalStatus: pendingSharedEval.approvalStatus,
          levelOrder: pendingSharedEval.levelOrder,
          isFinalApprover: pendingSharedEval.isFinalApprover,
          isProposalEvaluation: pendingSharedEval.isProposalEvaluation,
        }
      : null;

    if (
      !canViewEvaluationComparison({
        tabType,
        rfpStatus: row.rfpStatus ?? '',
        actor: actorWithAdmin,
        requestorManagers,
        pendingEval,
        evalCtxByApprovalId,
      })
    ) {
      throw new ForbiddenException(
        'You do not have access to evaluation comparison',
      );
    }

    const proposals = await this.db.proposalSubmissions.findMany({
      where: {
        rfpSubmissionId: id,
        isActive: true,
        status: {
          in: [
            PROPOSAL_STATUS.UNDER_REVIEW,
            PROPOSAL_STATUS.NEED_CLARIFICATION,
          ],
        },
      },
      select: {
        id: true,
        vendorId: true,
        proposalAmount: true,
        currency: true,
        status: true,
        organisations: { select: { organisationName: true } },
      },
    });

    const proposalIds = proposals.map((p) => p.id);
    const peaRaw =
      proposalIds.length === 0
        ? []
        : await this.db.proposalEvaluationApproval.findMany({
            where: {
              proposalSubmissionId: { in: proposalIds },
              isActive: true,
            },
            select: {
              id: true,
              proposalSubmissionId: true,
              submissionApprovalId: true,
              evaluatorID: true,
              status: true,
              recommendation: true,
              comments: true,
              proposalEvaluationScores: {
                where: { isActive: true },
                select: { score: true, weight: true },
              },
              userProfiles_proposalEvaluationApproval_evaluatorIDTouserProfiles:
                {
                  select: { firstName: true, lastName: true },
                },
              submissionApprovals: {
                select: {
                  levelOrder: true,
                  isFinalApprover: true,
                  roles: { select: { name: true } },
                },
              },
            },
          });

    const peaRows: EvalComparisonPeaRow[] = peaRaw.map((r) => {
      const levelOrder = r.submissionApprovals?.levelOrder ?? 0;
      const roleName = r.submissionApprovals?.roles?.name?.trim();
      const profile =
        r.userProfiles_proposalEvaluationApproval_evaluatorIDTouserProfiles;
      const evaluatorName = profile
        ? `${profile.firstName ?? ''} ${profile.lastName ?? ''}`.trim() || null
        : null;
      return {
        id: r.id,
        proposalSubmissionId: r.proposalSubmissionId,
        submissionApprovalId: r.submissionApprovalId,
        evaluatorID: r.evaluatorID,
        status: r.status,
        recommendation: r.recommendation,
        comments: r.comments,
        proposalEvaluationScores: r.proposalEvaluationScores,
        levelOrder,
        evaluatorLabel: roleName || `Evaluator ${levelOrder}`,
        evaluatorName,
        isFinalApprover: r.submissionApprovals?.isFinalApprover === true,
      };
    });

    const pendingNonFinal = row.submissionApprovals
      .filter(
        (a) =>
          a.isFinalApprover !== true &&
          a.approvalStatus === SUBMISSION_APPROVAL_STATUS.PENDING,
      )
      .sort((a, b) => a.levelOrder - b.levelOrder)[0];

    const comparisonProposals = buildEvaluationComparisonProposals({
      proposals: proposals
        .filter((p) => isComparisonEligibleProposalStatus(p.status))
        .map((p) => ({
          id: p.id,
          vendorId: p.vendorId,
          vendorName: p.organisations?.organisationName ?? null,
          status: p.status,
          proposalAmount:
            p.proposalAmount != null ? p.proposalAmount.toString() : null,
          currency: p.currency ?? null,
        })),
      peaRows,
      pendingNonFinalApprovalId: pendingNonFinal?.id ?? null,
    });

    return {
      rfpId: row.id,
      rfpStatus: row.rfpStatus ?? '',
      proposals: comparisonProposals,
    };
  }

  private async loadAiScoreByProposal(
    rfpId: string,
    criteria: Array<{ id: string; name: string | null; weight: number | null }>,
  ): Promise<Map<string, { score: number | null; status: string }>> {
    const totals = new Map<string, { score: number | null; status: string }>();
    if (!criteria.length) {
      console.log('[ai-report] scores', rfpId, 'NO_CRITERIA');
      return totals;
    }
    const assessments = await this.db.proposalAssessments.findMany({
      where: { rfpSubmissionId: rfpId },
      select: {
        proposalSubmissionId: true,
        status: true,
        proposalCriterionScores: {
          select: {
            evaluationCriteriaId: true,
            suggestedScore: true,
            explanation: true,
            evidence: true,
          },
        },
      },
    });
    for (const assessment of assessments) {
      const card = buildScorecard(
        criteria,
        assessment.proposalCriterionScores.map((score) => ({
          evaluationCriteriaId: score.evaluationCriteriaId,
          suggestedScore:
            score.suggestedScore != null ? Number(score.suggestedScore) : null,
          explanation: score.explanation,
          evidence: asEvidence(score.evidence),
        })),
      );
      totals.set(assessment.proposalSubmissionId, {
        score: assessment.status === 'ready' ? (card?.total ?? null) : null,
        status: assessment.status,
      });
    }
    console.log(
      '[ai-report] scores',
      rfpId,
      [...totals.entries()].map(([proposalId, row]) => ({
        proposalId,
        status: row.status,
        score: row.score,
      })),
    );
    return totals;
  }

  private async buildDelegationMaps(
    pendingRows: PendingApprovalOptions[],
    requestorManagers: {
      primaryManagerId: string | null;
      secondaryManagerId: string | null;
    } | null,
  ): Promise<Map<string, DelegationContext>> {
    const ctxByApprovalId = new Map<string, DelegationContext>();
    for (const row of pendingRows) {
      if (!row.delegationEnabled) continue;
      const ctx = await buildDelegationContext(this.db, {
        approval: {
          id: row.id,
          submissionId: row.submissionId ?? '',
          // RFP subset votes are keyed by rfpSubmissionId (toPendingApprovalOptions
          // stores the RFP id in submissionId).
          rfpSubmissionId: row.submissionId || undefined,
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

  private async resolveActorBucket(session: UserSession): Promise<ActorBucket> {
    // Shared session→profile resolver (no hardcoded system UUID fallback).
    const profileId = await resolveActorProfileId(this.db, session);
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

  async createAttachmentsZip(
    id: string,
    tabTypeRaw: string | undefined,
    session: UserSession,
  ) {
    const detail = await this.getById(id, tabTypeRaw, session);
    const files = await this.loadAttachmentZipFiles(id, detail.formTemplateId);
    if (!files.length) {
      throw new NotFoundException('No RFP attachments found');
    }
    const entries: ProposalAttachmentZipEntry[] = await Promise.all(
      files.map(async (file) => ({
        sourceFolder: file.sourceFolder,
        categoryName: file.categoryName,
        fileName: file.fileName,
        body: await getObjectBytes(file.fileKey),
      })),
    );
    return {
      fileName: rfpAttachmentsZipFileName(detail.rfpNumber, id),
      stream: createProposalAttachmentsArchive(entries),
    };
  }

  private async loadAttachmentZipFiles(
    rfpId: string,
    formTemplateId: string,
  ): Promise<
    Array<{
      sourceFolder: string;
      categoryName: string | null;
      fileName: string | null;
      fileKey: string;
    }>
  > {
    const files: Array<{
      sourceFolder: string;
      categoryName: string | null;
      fileName: string | null;
      fileKey: string;
    }> = [];

    const [
      fieldRows,
      rfpDocs,
      proposals,
      vendorClarificationDocs,
      proposalClarificationDocs,
    ] = await Promise.all([
      this.db.formField.findMany({
        where: { formTemplateId, isActive: true },
        select: { fieldKey: true, label: true },
      }),
      this.db.fileAttachments.findMany({
        where: {
          sourceType: ATTACHMENT_SOURCE_FORM_SUBMISSION,
          sourceId: rfpId,
          isActive: true,
          kind: ATTACHMENT_KIND.field,
        },
        orderBy: { createdAt: 'asc' },
        select: {
          fieldKey: true,
          originalFileName: true,
          fileKey: true,
        },
      }),
      this.db.proposalSubmissions.findMany({
        where: { rfpSubmissionId: rfpId, isActive: true },
        select: {
          id: true,
          organisations: { select: { organisationName: true } },
          proposalDocuments: {
            where: { isActive: true },
            orderBy: { uploadedAt: 'asc' },
            select: {
              documentName: true,
              fileAttachments: {
                select: { originalFileName: true, fileKey: true },
              },
            },
          },
        },
      }),
      this.db.rfpVendorQuestionDocuments.findMany({
        where: {
          isActive: true,
          rfpVendorQuestions: { rfpSubmissionId: rfpId, isActive: true },
        },
        orderBy: { uploadedAt: 'asc' },
        include: {
          fileAttachments: {
            select: { originalFileName: true, fileKey: true },
          },
          documentCategories: { select: { name: true } },
        },
      }),
      this.db.proposalClarificationDocuments.findMany({
        where: {
          isActive: true,
          proposalClarifications: {
            proposalSubmissions: { rfpSubmissionId: rfpId, isActive: true },
          },
        },
        orderBy: { uploadedAt: 'asc' },
        include: {
          fileAttachments: {
            select: { originalFileName: true, fileKey: true },
          },
          documentCategories: { select: { name: true } },
        },
      }),
    ]);

    const labelByKey = new Map(
      fieldRows
        .filter((f) => f.fieldKey)
        .map((f) => [f.fieldKey, f.label?.trim() || f.fieldKey] as const),
    );

    for (const doc of rfpDocs) {
      const key = doc.fieldKey?.trim() || '';
      files.push({
        sourceFolder: RFP_ZIP_FOLDER.rfp,
        categoryName:
          (key && labelByKey.get(key)) ||
          (key ? humanizeRfpZipFieldKey(key) : 'Uncategorized'),
        fileName: doc.originalFileName,
        fileKey: doc.fileKey,
      });
    }

    for (const proposal of proposals) {
      const vendorName =
        proposal.organisations?.organisationName?.trim() || 'Vendor';
      for (const doc of proposal.proposalDocuments) {
        files.push({
          sourceFolder: RFP_ZIP_FOLDER.proposal,
          categoryName: vendorName,
          fileName: doc.fileAttachments.originalFileName ?? doc.documentName,
          fileKey: doc.fileAttachments.fileKey,
        });
      }
    }

    for (const doc of [
      ...vendorClarificationDocs,
      ...proposalClarificationDocs,
    ]) {
      files.push({
        sourceFolder: RFP_ZIP_FOLDER.clarification,
        categoryName: doc.documentCategories?.name ?? null,
        fileName: doc.fileAttachments.originalFileName,
        fileKey: doc.fileAttachments.fileKey,
      });
    }

    return files.filter((file) => Boolean(file.fileKey?.trim()));
  }
}

function isoOrNull(value: Date | null | undefined): string | null {
  return value ? value.toISOString() : null;
}

type SubmissionApprovalForDetail = {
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
};

function toPendingApprovalOptions(
  approvals: SubmissionApprovalForDetail[],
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
    submissionId,
    workflowLevelId: a.workflowLevelId,
    delegationEnabled: a.workflowLevels?.delegationApproval ?? false,
    setupLevelOrder: a.workflowLevels?.levelOrder ?? a.levelOrder,
  }));
}
