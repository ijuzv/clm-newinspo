import type {
  FormDetailActivityDto,
  FormDetailFieldDto,
  FormDetailHeaderFieldDto,
  FormDetailQuestionnaireDto,
} from '../../../form-detail/dto/get-form-detail.response.dto.js';

export class RfpDetailClarificationCountsDto {
  unanswered!: number;
  answered!: number;
}

export class RfpDetailInvitationDto {
  id!: string;
  vendorId!: string;
  name!: string;
  code!: string | null;
  logoUrl!: string | null;
  contactPersonName!: string | null;
  email!: string | null;
  invitationStatus!: string | null;
  viewedAt!: string | null;
  respondedAt!: string | null;
  declinedAt!: string | null;
  invitationAt!: string | null;
  expiredAt!: string | null;
  clarifications!: RfpDetailClarificationCountsDto;
}

export class RfpDetailProposalDto {
  id!: string;
  vendorId!: string | null;
  name!: string | null;
  logoUrl!: string | null;
  contactPersonName!: string | null;
  email!: string | null;
  proposalAmount!: string | null;
  /** Set when status becomes submitted (forms.submittedDate). */
  submittedDate!: string | null;
  withdrawDate!: string | null;
  declinedDate!: string | null;
  proposalStatus!: string | null;
  clarifications!: RfpDetailClarificationCountsDto;
  canEvaluate!: boolean;
  canSelectProposal!: boolean;
  isView!: boolean;
  recommendation!: string | null;
  myScore!: number | null;
  /** AI scorecard total. Null until the assessment is ready or criteria are off. */
  aiScore!: number | null;
  aiScoreStatus!: string | null;
}

export class RfpDetailEvaluationSummaryItemDto {
  proposalId!: string;
  vendorId!: string | null;
  vendorName!: string | null;
  averageScore!: number | null;
  recommendedCount!: number;
  totalEvaluators!: number;
  evaluatorNames!: string[];
}

export class RfpDetailVendorSummaryDto {
  totalInvited!: number;
  viewed!: number;
  responded!: number;
  declined!: number;
  proposalsSubmitted!: number;
}

export class RfpDetailCriteriaDto {
  id!: string;
  criteria!: string | null;
  description!: string | null;
  weight!: number | null;
  score!: number | null;
}

export class RfpDetailAttachmentDto {
  id!: string;
  kind!: string;
  fieldKey!: string | null;
  originalFileName!: string | null;
  downloadUrl!: string | null;
}

export class RfpDetailWorkflowStepDto {
  kind!: 'rfp_approval' | 'vendors' | 'evaluation' | 'award';
  id!: string;
  label!: string;
  status!: 'pending' | 'in_progress' | 'completed' | 'rejected';
  levelOrder!: number | null;
  isFinalApprover?: boolean;
}

export class RfpDetailWorkflowDto {
  steps!: RfpDetailWorkflowStepDto[];
}

export class RfpDetailActionsDto {
  isApprover!: boolean;
  isRejection!: boolean;
  isReferBack!: boolean;
  isCompleteStep!: boolean;
  isEdit!: boolean;
  isFinalApprover!: boolean;
  /** From workflow level options — gate Approve modal (comments). */
  isApproveComments!: boolean;
  /** From workflow level options — gate Approve modal (questionnaire). */
  isApproveQuestionnaire!: boolean;
  approveQuestionnaireId!: string | null;
  isRejectComments!: boolean;
  isRejectQuestionnaire!: boolean;
  rejectQuestionnaireId!: string | null;
  isReferBackComments!: boolean;
  canExtendDeadline!: boolean;
  canRespondClarification!: boolean;
  canEvaluate!: boolean;
  canCompleteEvaluation!: boolean;
  canSkipEvaluation!: boolean;
  canSelectProposal!: boolean;
  canAwardProposal!: boolean;
  canCancelRfp!: boolean;
  canEscalate!: boolean;
  /** Final in-bucket My Approvals: comparison / approval summary matrix. */
  canViewEvaluationComparison!: boolean;
  /** True when an active contract formSubmission is linked to this RFP. */
  hasContractSubmission!: boolean;
}

export class RfpDetailSummaryDto {
  rfpName!: string | null;
  rfpNumber!: string | null;
  rfpCategory!: string | null;
  rfpType!: string | null;
  priority!: string | null;
  description!: string | null;
  requesterName!: string | null;
  requesterEmail!: string | null;
  department!: string | null;
  budgetType!: string | null;
  maximumBudget!: string | null;
  currency!: string | null;
  taxIncluded!: boolean | null;
  rfpStatus!: string | null;
  evaluationComments!: string | null;
  isEvaluationCriteriaEnabled!: boolean | null;
  proposalTemplateId!: string | null;
  evaluationTemplateId!: string | null;
}

export class RfpDetailRequirementsDto {
  scopeOfWork!: string | null;
  businessRequirements!: string | null;
  expectedDeliverables!: string | null;
  requiredServices!: string | null;
  expectedOutcomes!: string | null;
}

export class RfpDetailTimelineDto {
  submissionStartDate!: string | null;
  submissionDeadline!: string | null;
  evaluationStartDate!: string | null;
}

export class RfpLinkedContractSubmissionDto {
  id!: string;
  reference!: string;
  title!: string;
  status!: string;
  isActive!: boolean;
  vendorName!: string | null;
  vendorCode!: string | null;
  departmentName!: string | null;
  departmentCode!: string | null;
  contractValue!: string | null;
  contractStartDate!: string | null;
  contractEndDate!: string | null;
  createdAt!: string;
  createdBy!: string | null;
}

export class GetRfpFormDetailResponseDto {
  id!: string;
  rfpNumber!: string | null;
  name!: string | null;
  status!: string;
  canInviteVendor!: boolean;
  isInviteVendorWarning!: boolean;
  inviteVendorWarningMessage!: string | null;
  /** Requestor My Request: early-start evaluation while RFP is still open. */
  canStartEvaluationWorkflow!: boolean;
  isEvaluationWorkflowWarning!: boolean;
  evaluationWorkflowWarningMessage!: string | null;
  isWarning!: boolean;
  warningMessage!: string | null;
  formTemplateId!: string;
  summary!: RfpDetailSummaryDto;
  requirements!: RfpDetailRequirementsDto;
  timeline!: RfpDetailTimelineDto;
  details!: FormDetailFieldDto[];
  headerFields!: FormDetailHeaderFieldDto[];
  invitations!: RfpDetailInvitationDto[];
  proposals!: RfpDetailProposalDto[];
  evaluationSummary!: RfpDetailEvaluationSummaryItemDto[] | null;
  vendorSummary!: RfpDetailVendorSummaryDto;
  evaluationCriteria!: RfpDetailCriteriaDto[];
  attachments!: RfpDetailAttachmentDto[];
  workflow!: RfpDetailWorkflowDto;
  activity!: FormDetailActivityDto[];
  questionnaires!: FormDetailQuestionnaireDto[];
  actions!: RfpDetailActionsDto;
  /** Linked contract when this RFP has a form submission (any status). */
  contractSubmission!: RfpLinkedContractSubmissionDto | null;
}
