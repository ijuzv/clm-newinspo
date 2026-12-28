import type { Prisma } from '@clm/client-database';
import { isProposalClarificationAnswered } from '../rfp/rfp-clarifications.js';
import { RFP_STATUS } from '../rfp/rfp-status.js';
import { PROPOSAL_STATUS } from './proposal-evaluation.constants.js';

const EVALUABLE = new Set<string>([
  PROPOSAL_STATUS.UNDER_REVIEW,
  PROPOSAL_STATUS.NEED_CLARIFICATION,
]);

const VIEWABLE = new Set<string>([
  PROPOSAL_STATUS.UNDER_REVIEW,
  PROPOSAL_STATUS.NEED_CLARIFICATION,
  PROPOSAL_STATUS.SELECTED,
  PROPOSAL_STATUS.REJECTED,
  PROPOSAL_STATUS.WITHDRAWN,
]);

/** Proposal can be evaluated / clarified during RFP under_evaluation. */
export function isProposalEvaluable(
  status: string | null | undefined,
): boolean {
  return status != null && EVALUABLE.has(status);
}

/** Proposal row isView on RFP detail lists. */
export function isProposalViewable(
  status: string | null | undefined,
): boolean {
  return status != null && VIEWABLE.has(status);
}

/** RFP detail proposals[] isView — any tab, no actor gate. */
export function isRfpProposalRowViewable(
  rfpStatus: string | null | undefined,
  proposalStatus: string | null | undefined,
): boolean {
  return (
    (rfpStatus === RFP_STATUS.UNDER_EVALUATION ||
      rfpStatus === RFP_STATUS.AWARDED) &&
    isProposalViewable(proposalStatus)
  );
}

/** Select / award flags and API require under_review only. */
export function isProposalSelectable(
  status: string | null | undefined,
): boolean {
  return status === PROPOSAL_STATUS.UNDER_REVIEW;
}

export function resolveProposalStatusAfterClarificationRespond(
  allAnswered: boolean,
  current: string | null | undefined,
): string | null | undefined {
  if (
    allAnswered &&
    current === PROPOSAL_STATUS.NEED_CLARIFICATION
  ) {
    return PROPOSAL_STATUS.UNDER_REVIEW;
  }
  return current;
}

/** Vendor clarification resubmit — batch respond may advance status before PUT /resubmit. */
export function canVendorResubmitAfterClarification(input: {
  proposalStatus: string | null | undefined;
  rfpStatus: string | null | undefined;
  hasProposalClarifications: boolean;
}): boolean {
  const status = (input.proposalStatus ?? '').trim().toLowerCase();
  if (status === PROPOSAL_STATUS.NEED_CLARIFICATION) return true;
  if (status !== PROPOSAL_STATUS.UNDER_REVIEW) return false;
  const rfp = (input.rfpStatus ?? '').trim().toLowerCase();
  return (
    rfp === RFP_STATUS.UNDER_EVALUATION && input.hasProposalClarifications
  );
}

export function allProposalClarificationsAnswered(
  rows: Array<{
    vendorResponse: string | null;
    status: string | null;
  }>,
): boolean {
  if (rows.length === 0) return true;
  return rows.every((r) => isProposalClarificationAnswered(r));
}

/** SKIP / COMPLETE_ALL only — not per-proposal RECOMMEND / DO_NOT_RECOMMEND. */
export async function revertNeedClarificationProposals(
  tx: Prisma.TransactionClient,
  proposalIds: string[],
  actorId: string,
  now: Date,
): Promise<void> {
  if (proposalIds.length === 0) return;
  await tx.proposalSubmissions.updateMany({
    where: {
      id: { in: proposalIds },
      status: PROPOSAL_STATUS.NEED_CLARIFICATION,
    },
    data: {
      status: PROPOSAL_STATUS.UNDER_REVIEW,
      updatedBy: actorId,
      updatedAt: now,
    },
  });
}
