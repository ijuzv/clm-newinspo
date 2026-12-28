/**
 * Query params for GET `/api/ask-ai/proposals`.
 * Keys match reports.get_proposal_form_ai filter allowlist (exact spelling).
 * Email is p_email (session only). Sort is p_sort_columns / p_sort_order.
 * Nest-only: rfpSubmissionId (mapped to rfpNumber). Clarification *Min/*Max go to SQL.
 */

export class ListProposalsAskAiRequestDto {
  page?: string;
  pageSize?: string;
  /** Comma-separated scalar sort columns. One sortOrder for the list. */
  sortColumns?: string;
  sortOrder?: string;

  proposalSubmissionId?: string;
  /** Nest-only: resolved to rfpNumber before SQL (function has no rfpSubmissionId filter). */
  rfpSubmissionId?: string;

  proposalCode?: string;
  /**
   * Ask AI: submitted | open | under review | need_clarification | selected | rejected | withdrawn | declined.
   */
  proposalStatus?: string;
  currency?: string;
  vendorName?: string;
  vendorCode?: string;
  vendorRepresentativeName?: string;
  vendorRepresentativeEmail?: string;
  rfpNumber?: string;
  rfpName?: string;
  invitationStatus?: string;
  evaluationStatus?: string;
  recommendation?: string;
  proposalEvaluationApproverEmail?: string;
  proposalEvaluationApproverName?: string;
  evaluatorDepartmentName?: string;
  evaluatorDepartmentCode?: string;
  approvalStatus?: string;
  roleName?: string;
  delegateUserName?: string;
  delegateUserEmail?: string;
  contractCode?: string;
  proposalCodeEndsWith?: string;
  withdrawReason?: string;
  declineReason?: string;
  vendorInvitationSent?: string;
  proposalEvaluationStarted?: string;

  showPricingCriteria?: string;
  isProposalEvaluation?: string;
  isFinalApprover?: string;
  hasDelegation?: string;
  isDelegated?: string;
  isCurrentApprover?: string;
  isAwarded?: string;
  hasProposalDocuments?: string;

  proposalAmount?: string;
  proposalAmountMin?: string;
  proposalAmountMax?: string;
  levelOrder?: string;
  score?: string;
  evaluationApprovalCount?: string;
  proposalDocumentCount?: string;
  clarificationCount?: string;
  clarificationCountMin?: string;
  clarificationCountMax?: string;
  openClarificationCount?: string;
  openClarificationCountMin?: string;
  openClarificationCountMax?: string;
  answeredClarificationCount?: string;
  answeredClarificationCountMin?: string;
  answeredClarificationCountMax?: string;

  proposalSubmissionDate?: string;
  proposalSubmissionDateFrom?: string;
  proposalSubmissionDateTo?: string;
  clarificationEndDate?: string;
  clarificationEndDateFrom?: string;
  clarificationEndDateTo?: string;
  evaluationStartDate?: string;
  evaluationStartDateFrom?: string;
  evaluationStartDateTo?: string;
  evaluationSubmittedDate?: string;
  evaluationSubmittedDateFrom?: string;
  evaluationSubmittedDateTo?: string;
  evaluationCompletedAt?: string;
  evaluationCompletedAtFrom?: string;
  evaluationCompletedAtTo?: string;
  levelCompletedDate?: string;
  levelCompletedDateFrom?: string;
  levelCompletedDateTo?: string;
  awardedDate?: string;
  awardedDateFrom?: string;
  awardedDateTo?: string;
  respondedAt?: string;
  respondedAtFrom?: string;
  respondedAtTo?: string;
  invitationAt?: string;
  invitationAtFrom?: string;
  invitationAtTo?: string;
  viewedAt?: string;
  viewedAtFrom?: string;
  viewedAtTo?: string;
  declinedAt?: string;
  declinedAtFrom?: string;
  declinedAtTo?: string;
  withdrawDate?: string;
  withdrawDateFrom?: string;
  withdrawDateTo?: string;
  declinedDate?: string;
  declinedDateFrom?: string;
  declinedDateTo?: string;
}
