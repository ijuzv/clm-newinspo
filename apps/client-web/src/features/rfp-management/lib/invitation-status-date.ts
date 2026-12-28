import {
  FORM_SUBMISSION_STATUS,
  PROPOSAL_STATUS,
  RFP_STATUS,
  RFP_VENDOR_INVITATION_STATUS,
} from '@clm/workflow';
import type {
  RfpDetailInvitation,
  RfpDetailProposal,
} from '../api/rfp-form-api.js';

function normStatus(value: string | null | undefined): string {
  return (value ?? '').trim().toLowerCase().replace(/\s+/g, '_');
}

/** Date shown in the invitation table “Submitted” column from detail API timestamps. */
export function invitationStatusDate(
  invitation: Pick<
    RfpDetailInvitation,
    | 'invitationStatus'
    | 'viewedAt'
    | 'respondedAt'
    | 'declinedAt'
    | 'invitationAt'
    | 'expiredAt'
  >,
): string | null {
  switch (normStatus(invitation.invitationStatus)) {
    case RFP_VENDOR_INVITATION_STATUS.VIEWED:
      return invitation.viewedAt;
    case RFP_VENDOR_INVITATION_STATUS.RESPONDED:
      return invitation.respondedAt;
    case RFP_VENDOR_INVITATION_STATUS.DECLINED:
      return invitation.declinedAt;
    case RFP_VENDOR_INVITATION_STATUS.INVITED:
      return invitation.invitationAt ?? null;
    case RFP_VENDOR_INVITATION_STATUS.EXPIRED:
      return invitation.expiredAt ?? null;
    default:
      return null;
  }
}

/** Date shown in the proposals table “Submitted” column. */
export function proposalStatusDate(
  proposal: Pick<RfpDetailProposal, 'proposalStatus' | 'submittedDate'>,
  invitation?: Pick<
    RfpDetailInvitation,
    'viewedAt' | 'respondedAt' | 'declinedAt'
  > | null,
): string | null {
  switch (normStatus(proposal.proposalStatus)) {
    case 'viewed':
      return invitation?.viewedAt ?? null;
    case 'responded':
      return invitation?.respondedAt ?? proposal.submittedDate;
    case PROPOSAL_STATUS.DECLINED:
      return invitation?.declinedAt ?? proposal.submittedDate;
    case PROPOSAL_STATUS.SUBMITTED:
    case PROPOSAL_STATUS.UNDER_REVIEW:
    case PROPOSAL_STATUS.SHORTLISTED:
    case PROPOSAL_STATUS.SELECTED:
    case PROPOSAL_STATUS.REJECTED:
    case PROPOSAL_STATUS.PENDING_APPROVAL:
      return proposal.submittedDate;
    default:
      return proposal.submittedDate;
  }
}

export function formatInvitationStatusLabel(
  status: string | null | undefined,
  formatEnum: (value: string | null | undefined) => string,
  t: (key: string, opts?: Record<string, unknown>) => string,
): string {
  if (normStatus(status) === RFP_VENDOR_INVITATION_STATUS.OPEN) {
    return t('rfp:detail.notInvited', { defaultValue: 'Not Invited' });
  }
  return formatEnum(status);
}

export function isRfpDraft(status: string | null | undefined): boolean {
  return normStatus(status) === RFP_STATUS.DRAFT;
}

export function isRfpPendingApproval(status: string | null | undefined): boolean {
  return normStatus(status) === RFP_STATUS.PENDING_APPROVAL;
}

export function isRfpRejected(status: string | null | undefined): boolean {
  return normStatus(status) === RFP_STATUS.REJECTED;
}

export function isRfpReferBack(status: string | null | undefined): boolean {
  const key = normStatus(status);
  return (
    key === RFP_STATUS.REFER_BACK ||
    key === FORM_SUBMISSION_STATUS.REFERBACK
  );
}

export function isRfpPublished(status: string | null | undefined): boolean {
  return normStatus(status) === RFP_STATUS.PUBLISHED;
}

export function isRfpEditableStatus(status: string | null | undefined): boolean {
  return isRfpDraft(status) || isRfpReferBack(status);
}

/** Vendor Invitation: hide clarifications / submitted / action. */
export function hideInvitationDetailColumns(
  status: string | null | undefined,
): boolean {
  return (
    isRfpPendingApproval(status) ||
    isRfpRejected(status) ||
    isRfpReferBack(status) ||
    isRfpPublished(status)
  );
}

/** Open / declined proposals have no submitted payload to view. */
export function isProposalViewHidden(
  status: string | null | undefined,
): boolean {
  const key = normStatus(status);
  return key === 'open' || key === 'declined';
}

/** My Approvals: only rows the evaluator can view, evaluate, or select. */
export function isMyApprovalsProposalRow(row: {
  proposalStatus?: string | null;
  isView?: boolean;
  canEvaluate?: boolean;
  canSelectProposal?: boolean;
}): boolean {
  if (isProposalViewHidden(row.proposalStatus)) return false;
  return (
    row.isView === true ||
    row.canEvaluate === true ||
    row.canSelectProposal === true
  );
}

/** Invited vendors who have not responded or declined. */
export function notRespondedInvitationCount(summary: {
  totalInvited: number;
  responded: number;
  declined: number;
}): number {
  return Math.max(0, summary.totalInvited - summary.responded - summary.declined);
}
