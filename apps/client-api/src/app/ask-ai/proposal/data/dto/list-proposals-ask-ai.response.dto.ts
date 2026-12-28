/**
 * Response for GET `/api/ask-ai/proposals`.
 * Column names match reports.get_proposal_form_ai RETURNS TABLE (Nest-mapped subset).
 */

export class ProposalFormAiRowDto {
  proposalSubmissionId!: string;
  proposalCode!: string | null;
  proposalStatus!: string | null;
  proposalSubmissionDate!: string | null;
  withdrawDate!: string | null;
  declinedDate!: string | null;
  withdrawReason!: string | null;
  proposalAmount!: number | null;
  currency!: string | null;
  showPricingCriteria!: boolean | null;
  vendorRepresentativeName!: string | null;
  vendorRepresentativeEmail!: string | null;
  vendorName!: string | null;
  vendorCode!: string | null;
  rfpNumber!: string | null;
  rfpName!: string | null;
  invitationStatus!: string | null;
  invitationAt!: string | null;
  viewedAt!: string | null;
  respondedAt!: string | null;
  declinedAt!: string | null;
  declineReason!: string | null;
  /** Invitation clarification window end (date). */
  clarificationEndDate!: string | null;
  /** manual | system */
  vendorInvitationSent!: string | null;
  /** manual | system */
  proposalEvaluationStarted!: string | null;
  pricingCriteria!: unknown;
  evaluationStatus!: string | null;
  recommendation!: string | null;
  evaluationSubmittedDate!: string | null;
  evaluationCompletedAt!: string | null;
  evaluationStartDate!: string | null;
  levelCompletedDate!: string | null;
  proposalEvaluationApproverName!: string | null;
  proposalEvaluationApproverEmail!: string | null;
  evaluatorDepartmentName!: string | null;
  evaluatorDepartmentCode!: string | null;
  /** pending | approved | upcoming */
  approvalStatus!: string | null;
  isProposalEvaluation!: boolean | null;
  roleName!: string | null;
  levelOrder!: number | null;
  isFinalApprover!: boolean | null;
  hasDelegation!: boolean | null;
  isDelegated!: boolean | null;
  delegateUserName!: string | null;
  delegateUserEmail!: string | null;
  isCurrentApprover!: boolean | null;
  evaluationScores!: unknown;
  score!: number | null;
  evaluationApprovalCount!: number | null;
  isAwarded!: boolean | null;
  awardedDate!: string | null;
  contractCode!: string | null;
  proposalCodeEndsWith!: string | null;
  proposalDocumentCount!: number | null;
  hasProposalDocuments!: boolean | null;
  clarificationCount!: number | null;
  openClarificationCount!: number | null;
  answeredClarificationCount!: number | null;
  clarifications!: unknown;
  /** Absent on current SQL RETURNS; kept null so detail packaging stays typed. */
  workflowLevels!: unknown;
}

export class ListProposalsAskAiResponseDto {
  /** Same as totalSubmissions (DISTINCT proposalSubmissionId). */
  totalRows!: number;
  /** COUNT(DISTINCT proposalSubmissionId) for the applied filters. */
  totalSubmissions!: number;
  items!: ProposalFormAiRowDto[];
}
