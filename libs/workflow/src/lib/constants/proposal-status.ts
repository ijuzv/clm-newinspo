/**
 * Proposal submission statuses. Values match Prisma `proposal_status`.
 * Cross-layer mapping: docs/status-vocabulary.md
 * Canonical source: `@clm/workflow`.
 */
export const PROPOSAL_STATUS = {
  DRAFT: 'draft',
  SUBMITTED: 'submitted',
  OPEN: 'open',
  PENDING_APPROVAL: 'pending_approval',
  UNDER_REVIEW: 'under_review',
  SHORTLISTED: 'shortlisted',
  REJECTED: 'rejected',
  SELECTED: 'selected',
  WITHDRAWN: 'withdrawn',
  DECLINED: 'declined',
  NEED_CLARIFICATION: 'need_clarification',
  CANCELLED: 'cancelled',
} as const;

export type ProposalStatus =
  (typeof PROPOSAL_STATUS)[keyof typeof PROPOSAL_STATUS];
