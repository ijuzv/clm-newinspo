import { RFP_STATUS, RFP_VENDOR_INVITATION_STATUS } from '../rfp/rfp-status.js';
import { PROPOSAL_STATUS } from '../proposal-evaluation/proposal-evaluation.constants.js';
import { toUtcDateOnly } from '../common/dates/utc-date-only.js';

export type RfpSubmissionWindow = {
  rfpStatus: string | null;
  submissionStartDate: Date | null;
  submissionDeadline: Date | null;
};

export type VendorInvitationRow = {
  status: string | null;
};

export function isWithinSubmissionWindow(
  rfp: RfpSubmissionWindow | null,
): boolean {
  if (!rfp?.submissionStartDate || !rfp.submissionDeadline) return false;
  if (rfp.rfpStatus !== RFP_STATUS.OPEN) return false;
  const today = toUtcDateOnly(new Date());
  return (
    toUtcDateOnly(rfp.submissionStartDate) <= today &&
    toUtcDateOnly(rfp.submissionDeadline) >= today
  );
}

export function isOpenForProposalActions(
  rfp: RfpSubmissionWindow | null,
): boolean {
  return rfp?.rfpStatus === RFP_STATUS.OPEN;
}

export function canDeclineInvitation(
  rfp: RfpSubmissionWindow | null,
  proposalStatus?: string | null,
): boolean {
  const proposal = proposalStatus?.trim().toLowerCase() ?? '';
  return (
    rfp?.rfpStatus === RFP_STATUS.OPEN && proposal === PROPOSAL_STATUS.OPEN
  );
}

export function canEditProposal(
  proposalStatus: string | null | undefined,
  rfp: RfpSubmissionWindow | null,
): boolean {
  const status = proposalStatus?.trim().toLowerCase() ?? '';
  const rfpStatus = rfp?.rfpStatus?.trim().toLowerCase() ?? '';
  if (rfpStatus === RFP_STATUS.OPEN) {
    return (
      status === PROPOSAL_STATUS.OPEN ||
      status === PROPOSAL_STATUS.DRAFT ||
      status === PROPOSAL_STATUS.SUBMITTED
    );
  }
  return (
    rfpStatus === RFP_STATUS.UNDER_EVALUATION &&
    status === PROPOSAL_STATUS.NEED_CLARIFICATION
  );
}

export function canWithdrawProposal(
  proposalStatus: string | null | undefined,
  rfp: RfpSubmissionWindow | null,
): boolean {
  const propStatus = proposalStatus?.trim().toLowerCase() ?? '';
  const normalized =
    propStatus === 'under review' ? PROPOSAL_STATUS.UNDER_REVIEW : propStatus;
  if (!rfp) return false;
  const status = rfp.rfpStatus?.trim().toLowerCase() ?? '';
  if (status === RFP_STATUS.OPEN)
    return normalized === PROPOSAL_STATUS.SUBMITTED;
  if (status === RFP_STATUS.UNDER_EVALUATION) {
    return (
      normalized === PROPOSAL_STATUS.UNDER_REVIEW ||
      normalized === PROPOSAL_STATUS.NEED_CLARIFICATION
    );
  }
  return false;
}

export function canMarkInvitationViewed(
  status: string | null | undefined,
): boolean {
  return status?.trim().toLowerCase() === RFP_VENDOR_INVITATION_STATUS.INVITED;
}

/** Vendor may ask while RFP is open and today ≤ evaluation start date (UTC). */
export function canAskVendorClarification(
  rfp: { rfpStatus: string | null; evaluationStartDate: Date | null } | null,
  proposalStatus?: string | null,
): boolean {
  const proposal = proposalStatus?.trim().toLowerCase() ?? '';
  if (
    proposal === PROPOSAL_STATUS.DECLINED ||
    proposal === PROPOSAL_STATUS.WITHDRAWN
  ) {
    return false;
  }
  if (!rfp || rfp.rfpStatus !== RFP_STATUS.OPEN) return false;
  if (!rfp.evaluationStartDate) return false;
  const today = toUtcDateOnly(new Date());
  return toUtcDateOnly(rfp.evaluationStartDate) >= today;
}
