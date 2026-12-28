import { RFP_VENDOR_INVITATION_STATUS } from '../rfp-status.js';

const VIEWED_STATUSES = new Set<string>([
  RFP_VENDOR_INVITATION_STATUS.VIEWED,
  RFP_VENDOR_INVITATION_STATUS.RESPONDED,
  RFP_VENDOR_INVITATION_STATUS.DECLINED,
]);

export type InvitationCountInput = {
  status: string | null;
  viewedAt: Date | string | null;
};

export type ProposalCountInput = {
  status: string | null;
};

export function buildVendorSummary(
  invitations: InvitationCountInput[],
  proposals: ProposalCountInput[],
): {
  totalInvited: number;
  viewed: number;
  responded: number;
  declined: number;
  proposalsSubmitted: number;
} {
  return {
    totalInvited: invitations.length,
    viewed: invitations.filter(
      (i) => i.viewedAt != null || (i.status != null && VIEWED_STATUSES.has(i.status)),
    ).length,
    responded: invitations.filter(
      (i) => i.status === RFP_VENDOR_INVITATION_STATUS.RESPONDED,
    ).length,
    declined: invitations.filter(
      (i) => i.status === RFP_VENDOR_INVITATION_STATUS.DECLINED,
    ).length,
    proposalsSubmitted: proposals.filter(
      (p) => p.status != null && p.status !== 'draft',
    ).length,
  };
}
