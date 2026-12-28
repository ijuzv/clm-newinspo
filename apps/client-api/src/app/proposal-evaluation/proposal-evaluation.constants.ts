/**
 * Proposal evaluation status / recommendation constants.
 * Values match Prisma enums and app-owned string columns — never hardcode in services.
 */

/** forms.proposalEvaluationApproval.status — Prisma `evaluation_submission_status` */
export const EVALUATION_APPROVAL_STATUS = {
  DRAFT: 'draft',
  SUBMITTED: 'submitted',
  PENDING: 'pending',
  UPCOMING: 'upcoming',
  UNDER_REVIEW: 'under_review',
  COMPLETED: 'completed',
  SKIPPED: 'skipped',
  APPROVED: 'approved',
  REJECTED: 'rejected',
  SELECTED: 'selected',
  WITHDRAWN: 'withdrawn',
} as const;

export type EvaluationApprovalStatus =
  (typeof EVALUATION_APPROVAL_STATUS)[keyof typeof EVALUATION_APPROVAL_STATUS];

/**
 * Statuses that count as "done" for a proposal at the current evaluation level
 * (level can advance when every active proposal is in one of these).
 */
export const EVALUATION_LEVEL_TERMINAL_STATUSES: EvaluationApprovalStatus[] = [
  EVALUATION_APPROVAL_STATUS.COMPLETED,
  EVALUATION_APPROVAL_STATUS.SKIPPED,
  EVALUATION_APPROVAL_STATUS.WITHDRAWN,
  EVALUATION_APPROVAL_STATUS.SELECTED,
  EVALUATION_APPROVAL_STATUS.REJECTED,
];

/** @deprecated Import from `@clm/workflow` — re-export kept for existing relative imports. */
export {
  PROPOSAL_STATUS,
  type ProposalStatus,
} from '@clm/workflow';

/** forms.proposalEvaluationApproval.recommendation — Prisma `evaluation_recommendation` */
export const EVALUATION_RECOMMENDATION = {
  RECOMMEND: 'recommend',
  RECOMMEND_WITH_CONDITIONS: 'recommend_with_conditions',
  DO_NOT_RECOMMEND: 'do_not_recommend',
} as const;

export type EvaluationRecommendation =
  (typeof EVALUATION_RECOMMENDATION)[keyof typeof EVALUATION_RECOMMENDATION];

/** forms.rfpAwards.status — must match chk_rfp_award_status (V82) */
export const RFP_AWARD_STATUS = {
  DRAFT: 'draft',
  AWARDED: 'awarded',
  CANCELLED: 'cancelled',
} as const;

export type RfpAwardStatus =
  (typeof RFP_AWARD_STATUS)[keyof typeof RFP_AWARD_STATUS];

/** forms.proposalClarifications.status — app-owned varchar */
export const CLARIFICATION_STATUS = {
  OPEN: 'open',
} as const;

export type ClarificationStatus =
  (typeof CLARIFICATION_STATUS)[keyof typeof CLARIFICATION_STATUS];

/** API response currentStep.status — UI only, not a DB column */
export const EVALUATION_STEP_UI_STATUS = {
  IN_PROGRESS: 'IN_PROGRESS',
  COMPLETED: 'COMPLETED',
} as const;

export type EvaluationStepUiStatus =
  (typeof EVALUATION_STEP_UI_STATUS)[keyof typeof EVALUATION_STEP_UI_STATUS];

/** Default comment for SKIP bulk action (COMPLETE_ALL uses null comments) */
export const EVALUATION_BULK_COMMENT = {
  SKIP: 'Skipped',
} as const;

