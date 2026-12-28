import { PROPOSAL_STATUS } from '@clm/workflow';

/** Statuses that never carry proposal file uploads. */
const NO_PROPOSAL_DOCS = new Set<string>([
  PROPOSAL_STATUS.OPEN,
  PROPOSAL_STATUS.DRAFT,
  PROPOSAL_STATUS.CANCELLED,
  PROPOSAL_STATUS.DECLINED,
  PROPOSAL_STATUS.WITHDRAWN,
]);

export function proposalMayHaveDocuments(
  proposalStatus: string | null | undefined,
): boolean {
  const status = proposalStatus?.trim();
  if (!status) return false;
  return !NO_PROPOSAL_DOCS.has(status);
}

type ClarificationCounts = { unanswered?: number; answered?: number };

function clarificationTotal(c?: ClarificationCounts | null): number {
  return (c?.unanswered ?? 0) + (c?.answered ?? 0);
}

/** Vendor-question clarifications are counted on invitations from GET detail. */
export function hasVendorClarificationActivity(
  invitations: ReadonlyArray<{ clarifications?: ClarificationCounts | null }>,
): boolean {
  return invitations.some((row) => clarificationTotal(row.clarifications) > 0);
}
