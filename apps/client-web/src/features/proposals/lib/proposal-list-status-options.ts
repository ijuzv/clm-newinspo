import { PROPOSAL_STATUS } from '@clm/workflow';

/** Internal list filter — open/draft stubs are vendor-facing only. */
const INTERNAL_LIST_STATUSES = [
  PROPOSAL_STATUS.SUBMITTED,
  PROPOSAL_STATUS.UNDER_REVIEW,
  PROPOSAL_STATUS.NEED_CLARIFICATION,
  PROPOSAL_STATUS.CANCELLED,
] as const;

/** Static status filter values for the proposals list (passed as `?status=`). */
export function proposalListStatusValues(isVendor = false): string[] {
  // Draft + open are vendor-only — internals never see those stubs in the filter.
  if (isVendor) {
    return [
      PROPOSAL_STATUS.OPEN,
      PROPOSAL_STATUS.DRAFT,
      PROPOSAL_STATUS.SUBMITTED,
      PROPOSAL_STATUS.UNDER_REVIEW,
      PROPOSAL_STATUS.NEED_CLARIFICATION,
      PROPOSAL_STATUS.CANCELLED,
    ];
  }
  return [...INTERNAL_LIST_STATUSES];
}
