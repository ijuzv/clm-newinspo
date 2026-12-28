import type { ProposalRow } from '../api/types.js';
import {
  PROPOSAL_STATUS,
  RFP_STATUS,
  RFP_VENDOR_INVITATION_STATUS,
} from '@clm/workflow';

export function proposalDisplayDate(proposal: {
  proposalDate?: string | null;
  createdAt?: string | null;
}): string | null {
  return proposal.proposalDate ?? proposal.createdAt ?? null;
}

export function proposalVendorName(proposal: ProposalRow): string {
  return (
    proposal.organisations?.organisationName?.trim() ||
    proposal.vendorRepresentativeName?.trim() ||
    'Vendor'
  );
}

export function proposalCodeLabel(proposal: ProposalRow): string {
  return proposal.proposalCode?.trim() || proposal.id.slice(0, 8);
}

export function proposalRfpLabel(proposal: ProposalRow): string {
  return (
    proposal.rfpSubmissions?.rfpNumber?.trim() ||
    proposal.rfpSubmissions?.rfpName?.trim() ||
    'RFP'
  );
}

export function proposalRfpTitle(proposal: ProposalRow): string {
  return proposal.rfpSubmissions?.rfpName?.trim() || proposalRfpLabel(proposal);
}

function utcDateOnly(input?: string | null): string | null {
  const value = input?.trim();
  if (!value) return null;
  return value.slice(0, 10);
}

/** Matches API window: open status, start ≤ today, deadline date still open (UTC). */
export function isProposalSubmissionWindowOpen(rfp: {
  rfpStatus: string | null;
  submissionStartDate?: string | null;
  submissionDeadline?: string | null;
}): boolean {
  if (rfp.rfpStatus !== RFP_STATUS.OPEN) return false;
  const today = new Date().toISOString().slice(0, 10);
  const start = utcDateOnly(rfp.submissionStartDate);
  const deadline = utcDateOnly(rfp.submissionDeadline);
  if (!start || !deadline) return false;
  return start <= today && deadline >= today;
}

/** Vendor may ask while the submission window is open and before evaluation starts. */
export function canAskVendorClarification(input: {
  rfpStatus?: string | null;
  submissionStartDate?: string | null;
  submissionDeadline?: string | null;
  evaluationStartDate?: string | null;
  proposalStatus?: string | null;
  invitationStatus?: string | null;
}): boolean {
  const proposal = input.proposalStatus?.trim().toLowerCase() ?? '';
  if (
    proposal === PROPOSAL_STATUS.DECLINED ||
    proposal === PROPOSAL_STATUS.WITHDRAWN
  ) {
    return false;
  }
  const invitation = input.invitationStatus?.trim().toLowerCase() ?? '';
  if (
    invitation === RFP_VENDOR_INVITATION_STATUS.DECLINED ||
    invitation === RFP_VENDOR_INVITATION_STATUS.EXPIRED
  ) {
    return false;
  }
  if (
    !isProposalSubmissionWindowOpen({
      rfpStatus: input.rfpStatus ?? null,
      submissionStartDate: input.submissionStartDate,
      submissionDeadline: input.submissionDeadline,
    })
  ) {
    return false;
  }
  const today = new Date().toISOString().slice(0, 10);
  const questionDeadline = utcDateOnly(input.evaluationStartDate);
  if (questionDeadline && questionDeadline <= today) return false;
  return true;
}

export function displayFieldValue(value: unknown): string {
  if (value == null || value === '') return '—';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '—';
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) {
    const parts = value
      .map((item) => displayFieldValue(item))
      .filter((item) => item !== '—');
    return parts.length ? parts.join(', ') : '—';
  }
  if (typeof value === 'object') {
    const record = value as { label?: unknown; name?: unknown; code?: unknown };
    const named =
      (typeof record.label === 'string' && record.label) ||
      (typeof record.name === 'string' && record.name) ||
      (typeof record.code === 'string' && record.code);
    if (named) return named;
  }
  return '—';
}
