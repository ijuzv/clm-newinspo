import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import {
  asBenefits,
  asEvidence,
  toAiReport,
} from '../../proposal-assessment/ai-scorecard.js';
import { SUBMISSION_APPROVAL_STATUS } from '@clm/workflow';
import type { RequestorManagerIds } from '@clm/workflow';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { ActorPermissionsService } from '../../common/actor-permissions.service.js';
import { PROFILE_DELEGATION, ROLE_CODES } from '../../common/constants.js';
import {
  computeCompleteStepAccess,
  findLowestPendingApprovalRow,
  findPendingApprovalForActorWithDelegation,
  loadAdminDelegatorBuckets,
} from '../../delegation/delegation.access.js';
import { buildDelegationContext } from '../../delegation/delegation.resolver.js';
import type { DelegationContext } from '../../delegation/delegation.types.js';
import type { PendingApprovalOptions } from '../../form-detail/mappers/actions.builder.js';
import {
  type ActorBucket,
  type ApprovalRowForAccess,
} from '../../form-detail/tab-access/tab-access.js';
import { buildProposalEvalActionFlags } from '../../proposal-evaluation/proposal-eval-access.js';
import { mapAttachmentsWithDownloadUrls } from '../../form-submissions/file-attachments.helper.js';
import {
  resolveClarificationEndDate,
  resolveSingleProposalClarificationWarning,
} from '../../proposal-evaluation/clarification-warning.js';
import {
  CLARIFICATION_STATUS,
} from '../../proposal-evaluation/proposal-evaluation.constants.js';
import {
  isProposalEvaluable,
} from '../../proposal-evaluation/proposal-status.helpers.js';
import { dateOnlyIso } from '../rfp-deadline.js';
import { RFP_STATUS } from '../rfp-status.js';
import {
  isRfpDetailTabType,
  RFP_DETAIL_TAB_TYPES,
  type RfpDetailTabType,
} from './constants/tab-types.js';
import { responseRowToValue } from '../../form-detail/mappers/response-value.mapper.js';
import { FORM_RESPONSE_VALUE_SELECT } from '../../form-detail/mappers/response-row.select.js';
import { assembleProposalDetailFields } from './assemble-proposal-detail-fields.js';
import type { GetRfpProposalDetailResponseDto } from './dto/index.js';
import {
  resolveProposalEvaluationDetail,
  type ProposalPeaRow,
} from './my-evaluation.js';
import { buildPricingCriteriaDetail } from './pricing-criteria-detail.js';
import { resolveRfpLookupNames } from './resolve-lookups.js';
import { resolveRfpApprovedListAccess } from './rfp-approved-access.js';
import { assertRfpTabRecordAccess } from './tab-access.js';
import { toRfpTypedDetail } from './to-typed.js';

const TEMPLATE_FIELDS_SELECT = {
  fields: {
    where: { isActive: true },
    orderBy: { sortOrder: 'asc' as const },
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
};

const RESPONSE_SELECT = FORM_RESPONSE_VALUE_SELECT;

const EMPTY_RFP_TYPED = {
  rfpName: null,
  rfpNumber: null,
  rfpCategory: null,
  rfpType: null,
  priority: null,
  description: null,
  scopeOfWork: null,
  businessRequirements: null,
  expectedDeliverables: null,
  requiredServices: null,
  expectedOutcomes: null,
  requesterName: null,
  requesterEmail: null,
  department: null,
  submissionStartDate: null,
  submissionDeadline: null,
  evaluationStartDate: null,
  budgetType: null,
  maximumBudget: null,
  currency: null,
  taxIncluded: null,
  rfpStatus: null,
  evaluationComments: null,
  isEvaluationCriteriaEnabled: null,
  proposalTemplateId: null,
  evaluationTemplateId: null,
};

type EvaluationActionFlags = {
  canRecommend: boolean;
  canDoNotRecommend: boolean;
  canAskClarification: boolean;
  canAwardProposal: boolean;
};

function emptyEvaluationActionFlags(): EvaluationActionFlags {
  return {
    canRecommend: false,
    canDoNotRecommend: false,
    canAskClarification: false,
    canAwardProposal: false,
  };
}

@Injectable()
export class RfpProposalDetailService {
  constructor(
    private readonly db: PrismaService,
    private readonly actorPermissions: ActorPermissionsService,
  ) {}

  async getById(
    rfpId: string,
    proposalId: string,
    tabTypeRaw: string | undefined,
    session: UserSession,
  ): Promise<GetRfpProposalDetailResponseDto> {
    if (!isRfpDetailTabType(tabTypeRaw)) {
      throw new BadRequestException(
        'tabType is required and must be a valid RFP tab component code',
      );
    }
    const tabType: RfpDetailTabType = tabTypeRaw;

    const actor = await this.resolveActorBucket(session);
    const vendorOrg = await this.db.organisations.findFirst({
      where: { linkedUserProfileId: actor.profileId, isActive: true },
      select: { id: true },
    });
    if (vendorOrg) {
      throw new ForbiddenException('Vendor users cannot access this RFP proposal.');
    }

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
        rfpTemplateId: true,
        proposalTemplateId: true,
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
            isFinalApprover: true,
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
            roles: { select: { name: true } },
          },
        },
      },
    });
    if (!rfp) throw new NotFoundException('RFP not found');

    const proposal = await this.db.proposalSubmissions.findFirst({
      where: {
        id: proposalId,
        rfpSubmissionId: rfpId,
        isActive: true,
      },
      select: {
        id: true,
        vendorId: true,
        proposalCode: true,
        status: true,
        proposalAmount: true,
        currency: true,
        proposalDate: true,
        submittedDate: true,
        withdrawDate: true,
        declinedDate: true,
        showPricingCriteria: true,
        proposalSummary: true,
        proposedSolution: true,
        declaration: true,
        vendorRepresentativeName: true,
        vendorRepresentativeEmail: true,
        withdrawReason: true,
        organisations: {
          select: { organisationName: true },
        },
      },
    });
    if (!proposal) throw new NotFoundException('Proposal not found');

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
    const approvalRows = toPendingApprovalOptions(rfpApprovals, rfp.id);
    const evalApprovalRows = toPendingApprovalOptions(evalApprovals, rfp.id);

    const actorWithAdmin = { ...actor, isAdmin: effectiveAdmin };
    const rfpStatus = rfp.rfpStatus ?? '';
    const bucketRows =
      rfpStatus === RFP_STATUS.UNDER_EVALUATION
        ? evalApprovalRows
        : approvalRows;

    const pendingBucketRows = bucketRows.filter(
      (r) => r.approvalStatus === SUBMISSION_APPROVAL_STATUS.PENDING,
    );
    const bucketCtx = await this.buildDelegationMaps(
      pendingBucketRows,
      requestorManagers,
    );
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
      delegateAdminTabBypass: completeStepAccess.delegateAdminTabBypass,
    });

    const pendingEval =
      evalApprovals
        .filter((a) => a.approvalStatus === SUBMISSION_APPROVAL_STATUS.PENDING)
        .sort((a, b) => a.levelOrder - b.levelOrder)[0] ?? null;

    const [documents, fields, criteria, peaRows, clarWarning, assessment] =
      await Promise.all([
      this.loadDocuments(proposal.id),
      this.loadTypedAndDynamicFields({
        rfpId: rfp.id,
        proposalId: proposal.id,
        proposalTemplateId: rfp.proposalTemplateId,
        showPricingCriteria: proposal.showPricingCriteria,
      }),
      this.loadEvaluationCriteria(rfp.id),
      this.loadProposalPeaRows(proposal.id),
      this.loadProposalClarificationWarning(rfp.id, proposal),
      this.loadAssessment(proposal.id),
    ]);

    const pendingEvalCtx =
      pendingEval != null ? (bucketCtx.get(pendingEval.id) ?? null) : null;

    const actions = (() => {
      if (!isProposalEvaluable(proposal.status)) {
        return emptyEvaluationActionFlags();
      }
      const flags = buildProposalEvalActionFlags({
        tabType,
        rfpStatus,
        pending: pendingEval
          ? {
              id: pendingEval.id,
              roleId: pendingEval.roleId,
              userId: pendingEval.userId,
              delegateUserId: pendingEval.delegateUserId,
              departmentId: pendingEval.departmentId,
              approvalStatus: pendingEval.approvalStatus,
              isReportingManager: pendingEval.isReportingManager,
              isFinalApprover: pendingEval.isFinalApprover,
              submissionId: rfp.id,
              workflowLevelId: pendingEval.workflowLevelId,
            }
          : null,
        actor: actorWithAdmin,
        requestorManagers,
        delegationEnabled: pendingEvalCtx != null,
        delegationCtx: pendingEvalCtx,
        adminDelegatorBuckets: actorWithAdmin.adminDelegatorBuckets,
        proposalStatus: proposal.status,
      });
      return {
        canRecommend: flags.canRecommend,
        canDoNotRecommend: flags.canDoNotRecommend,
        canAskClarification: flags.canAskClarification,
        canAwardProposal: flags.canAwardProposal,
      };
    })();

    const { myEvaluation, evaluationSummary } = resolveProposalEvaluationDetail(
      {
        tabType,
        rfpStatus,
        evalApprovals,
        pendingEval,
        actorInPendingBucket: pendingInBucket,
        actorProfileId: actorWithAdmin.profileId,
        criteria,
        peaRows,
      },
    );

    return {
      rfpId: rfp.id,
      proposalId: proposal.id,
      isWarning: clarWarning.isWarning,
      warningMessage: clarWarning.warningMessage,
      closedAt: clarWarning.closedAt,
      proposal: {
        vendorId: proposal.vendorId,
        vendorName: proposal.organisations?.organisationName ?? null,
        proposalNumber: proposal.proposalCode,
        proposalStatus: proposal.status,
        proposalAmount:
          proposal.proposalAmount != null
            ? proposal.proposalAmount.toString()
            : null,
        currency: proposal.currency,
        proposalDate: proposal.proposalDate
          ? dateOnlyIso(proposal.proposalDate)
          : null,
        submittedDate: proposal.submittedDate
          ? dateOnlyIso(proposal.submittedDate)
          : null,
        withdrawDate: proposal.withdrawDate
          ? dateOnlyIso(proposal.withdrawDate)
          : null,
        declinedDate: proposal.declinedDate
          ? dateOnlyIso(proposal.declinedDate)
          : null,
        rfpStatus: rfp.rfpStatus,
        proposalSummary: proposal.proposalSummary,
        proposedSolution: proposal.proposedSolution,
        declaration: proposal.declaration,
        vendorRepresentativeName: proposal.vendorRepresentativeName,
        vendorRepresentativeEmail: proposal.vendorRepresentativeEmail,
        withdrawReason: proposal.withdrawReason,
      },
      details: fields.details,
      headerFields: fields.headerFields,
      pricingCriteria: fields.pricingCriteria,
      rfp: fields.rfp,
      documents,
      actions,
      evaluationSummary,
      myEvaluation,
      aiReport: toAiReport(
        assessment,
        (assessment?.proposalComplianceFindings ?? []).map((finding) => ({
          fieldKey: finding.fieldKey,
          label: finding.label,
          result: finding.result,
          explanation: finding.explanation,
          evidence: asEvidence(finding.evidence),
        })),
        criteria.map((criterion) => ({
          id: criterion.id,
          name: criterion.criteriaName,
          weight: criterion.weight,
        })),
        (assessment?.proposalCriterionScores ?? []).map((score) => ({
          evaluationCriteriaId: score.evaluationCriteriaId,
          suggestedScore:
            score.suggestedScore != null ? Number(score.suggestedScore) : null,
          explanation: score.explanation,
          evidence: asEvidence(score.evidence),
        })),
        asBenefits(assessment?.additionalBenefits),
      ),
    };
  }

  private loadAssessment(proposalId: string) {
    return this.db.proposalAssessments.findUnique({
      where: { proposalSubmissionId: proposalId },
      include: {
        proposalComplianceFindings: { orderBy: { sortOrder: 'asc' } },
        proposalCriterionScores: true,
      },
    });
  }

  private async loadEvaluationCriteria(rfpId: string) {
    const rows = await this.db.rfpEvaluationCriteria.findMany({
      where: { rfpSubmissionId: rfpId, isActive: true },
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        criteriaName: true,
        description: true,
        weight: true,
        maximumScore: true,
      },
    });
    return rows.map((c) => ({
      id: c.id,
      criteriaName: c.criteriaName,
      description: c.description,
      weight: c.weight != null ? Number(c.weight) : null,
      maximumScore: c.maximumScore != null ? Number(c.maximumScore) : null,
    }));
  }

  private async loadProposalPeaRows(proposalId: string): Promise<ProposalPeaRow[]> {
    const rows = await this.db.proposalEvaluationApproval.findMany({
      where: { proposalSubmissionId: proposalId, isActive: true },
      select: {
        id: true,
        submissionApprovalId: true,
        evaluatorID: true,
        status: true,
        recommendation: true,
        comments: true,
        proposalEvaluationScores: {
          where: { isActive: true },
          select: { evaluationCriteriaId: true, score: true, weight: true },
        },
        userProfiles_proposalEvaluationApproval_evaluatorIDTouserProfiles: {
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

    return rows.map((row) => {
      const levelOrder = row.submissionApprovals?.levelOrder ?? 0;
      const roleName = row.submissionApprovals?.roles?.name?.trim();
      const profile =
        row.userProfiles_proposalEvaluationApproval_evaluatorIDTouserProfiles;
      const evaluatorName = profile
        ? `${profile.firstName ?? ''} ${profile.lastName ?? ''}`.trim() || null
        : null;
      return {
        id: row.id,
        submissionApprovalId: row.submissionApprovalId,
        evaluatorID: row.evaluatorID,
        status: row.status,
        recommendation: row.recommendation,
        comments: row.comments,
        proposalEvaluationScores: row.proposalEvaluationScores.map((s) => ({
          evaluationCriteriaId: s.evaluationCriteriaId,
          score: s.score,
          weight: s.weight,
        })),
        levelOrder,
        evaluatorLabel: roleName || `Evaluator ${levelOrder}`,
        evaluatorName,
        isFinalApprover: row.submissionApprovals?.isFinalApprover === true,
      };
    });
  }

  private async loadTypedAndDynamicFields(input: {
    rfpId: string;
    proposalId: string;
    proposalTemplateId: string | null;
    showPricingCriteria: boolean | null;
  }) {
    const [proposalTemplate, proposalResponses, rfpRow] = await Promise.all([
      input.proposalTemplateId
        ? this.db.formTemplate.findFirst({
            where: { id: input.proposalTemplateId },
            select: TEMPLATE_FIELDS_SELECT,
          })
        : Promise.resolve(null),
      this.db.proposalSubmissionResponses.findMany({
        where: { proposalSubmissionId: input.proposalId },
        orderBy: { createdAt: 'asc' },
        select: RESPONSE_SELECT,
      }),
      this.db.rfpSubmissions.findFirst({
        where: { id: input.rfpId, isActive: true },
        select: {
          rfpName: true,
          rfpNumber: true,
          rfpCategory: true,
          rfpType: true,
          priority: true,
          description: true,
          scopeOfWork: true,
          businessRequirements: true,
          expectedDeliverables: true,
          requiredServices: true,
          expectedOutcomes: true,
          requesterName: true,
          requesterEmail: true,
          department: true,
          submissionStartDate: true,
          submissionDeadline: true,
          evaluationStartDate: true,
          budgetType: true,
          maximumBudget: true,
          currency: true,
          taxIncluded: true,
          rfpStatus: true,
          evaluationComments: true,
          isEvaluationCriteriaEnabled: true,
          proposalTemplateId: true,
          evaluationTemplateId: true,
        },
      }),
    ]);

    const fields = proposalTemplate?.fields ?? [];
    const lookupNameByFieldId = await resolveRfpLookupNames(
      this.db,
      fields,
      proposalResponses,
    );
    const { details, headerFields } = assembleProposalDetailFields(
      fields,
      proposalResponses,
      lookupNameByFieldId,
    );

    const pricingField = fields.find((f) => f.type === 'pricingCriteria');
    const pricingResponse = pricingField
      ? proposalResponses.find((r) => r.fieldId === pricingField.id)
      : undefined;
    const optionLabelById = new Map(
      fields.flatMap((f) =>
        f.inputOptions.map((o) => [o.id, o.optionValue] as const),
      ),
    );
    const pricingFieldValue = pricingResponse
      ? responseRowToValue({
          ...pricingResponse,
          optionLabel: pricingResponse.optionValueRef
            ? (optionLabelById.get(pricingResponse.optionValueRef) ?? null)
            : null,
        })
      : null;

    return {
      details,
      headerFields,
      pricingCriteria: buildPricingCriteriaDetail({
        showPricingCriteria: input.showPricingCriteria,
        pricingFieldValue,
      }),
      rfp: toRfpTypedDetail(rfpRow ?? EMPTY_RFP_TYPED),
    };
  }

  private async loadDocuments(proposalId: string) {
    const docs = await this.db.proposalDocuments.findMany({
      where: { proposalSubmissionId: proposalId, isActive: true },
      orderBy: { uploadedAt: 'asc' },
      select: {
        id: true,
        documentName: true,
        fileAttachments: {
          select: {
            id: true,
            kind: true,
            fieldKey: true,
            fileKey: true,
            originalFileName: true,
            fileType: true,
            sizeInBytes: true,
          },
        },
      },
    });
    const withUrls = await mapAttachmentsWithDownloadUrls(
      docs.map((d) => ({
        id: d.fileAttachments.id,
        kind: d.fileAttachments.kind,
        fieldKey: d.fileAttachments.fieldKey,
        fileKey: d.fileAttachments.fileKey,
        originalFileName:
          d.fileAttachments.originalFileName ?? d.documentName,
        fileType: d.fileAttachments.fileType,
        sizeInBytes: d.fileAttachments.sizeInBytes,
      })),
    );
    return withUrls.map((a, i) => ({
      id: docs[i]!.id,
      name: a.originalFileName ?? docs[i]!.documentName,
      downloadUrl: a.downloadUrl,
    }));
  }

  private async buildDelegationMaps(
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

  private async loadProposalClarificationWarning(
    rfpId: string,
    proposal: {
      id: string;
      vendorId: string | null;
      status: string | null;
    },
  ) {
    if (!proposal.vendorId) {
      return resolveSingleProposalClarificationWarning({
        status: proposal.status,
        hasOpenClarification: false,
        closedAt: null,
      });
    }
    const [openClar, invitation] = await Promise.all([
      this.db.proposalClarifications.findFirst({
        where: {
          proposalSubmissionId: proposal.id,
          status: CLARIFICATION_STATUS.OPEN,
        },
        select: { id: true, closedAt: true },
      }),
      this.db.rfpVendorInvitations.findFirst({
        where: {
          rfpSubmissionId: rfpId,
          vendorId: proposal.vendorId,
          isActive: true,
        },
        select: { clarificationEndDate: true },
      }),
    ]);
    const endByProposal = openClar
      ? new Map([[proposal.id, openClar.closedAt ?? null]])
      : undefined;
    const endByVendor = new Map([
      [proposal.vendorId, invitation?.clarificationEndDate ?? null],
    ]);
    return resolveSingleProposalClarificationWarning({
      status: proposal.status,
      hasOpenClarification: openClar != null,
      closedAt: resolveClarificationEndDate(
        proposal.id,
        proposal.vendorId,
        endByProposal,
        endByVendor,
      ),
    });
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
    const isVendorRole = mappings.some((m) => m.role.code === ROLE_CODES.VENDOR);
    if (isVendorRole) {
      throw new ForbiddenException('Vendor users cannot access this RFP proposal.');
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
      roleIds: [...new Set(mappings.map((m) => m.roleId))],
      departmentIds: [...new Set(mappings.map((m) => m.departmentId))],
      hasDelegateUserRole,
      adminDelegatorIds: adminDelegatorBuckets.map((b) => b.profileId),
      adminDelegatorBuckets,
    };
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
    throw new ForbiddenException('User profile not found for this session.');
  }
}

function toPendingApprovalOptions(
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
    submissionId,
    workflowLevelId: a.workflowLevelId,
    delegationEnabled: a.workflowLevels?.delegationApproval ?? false,
    setupLevelOrder: a.workflowLevels?.levelOrder ?? a.levelOrder,
  }));
}
