import { dateOnlyIso, toUtcDateOnly } from '../rfp/rfp-deadline.js';
import {
  CLARIFICATION_STATUS,
  PROPOSAL_STATUS,
} from './proposal-evaluation.constants.js';

export type ClarificationWarningEntry = {
  vendorName: string | null;
  closedAt: string | null;
  warningMessage: string;
};

export type ClarificationWarningProposal = {
  proposalId: string;
  vendorId: string;
  vendorName: string | null;
  closedAt: string | null;
  isWarning: true;
  warningMessage: string;
};

export type ClarificationWarningProposalInput = {
  proposalId: string;
  vendorId: string;
  vendorName: string | null;
  status: string | null;
};

/** Only under_review / need_clarification proposals participate in clar warnings. */
export function isProposalClarificationWarningEligible(
  status: string | null | undefined,
): boolean {
  const value = (status ?? '').trim().toLowerCase();
  return (
    value === PROPOSAL_STATUS.UNDER_REVIEW ||
    value === PROPOSAL_STATUS.NEED_CLARIFICATION
  );
}

export function resolveClarificationWarnings(input: {
  proposals: ClarificationWarningProposalInput[];
  openClarificationProposalIds: Set<string>;
  closedAtByVendorId: Map<string, Date | null>;
  /** Open clarification row deadline; takes precedence over invitation when set. */
  closedAtByProposalId?: Map<string, Date | null>;
  today?: Date;
  requireEligibleStatus?: boolean;
}): Map<string, ClarificationWarningEntry> {
  const result = new Map<string, ClarificationWarningEntry>();
  const today = input.today ?? new Date();
  const requireEligibleStatus = input.requireEligibleStatus !== false;

  for (const p of input.proposals) {
    if (requireEligibleStatus && !isProposalClarificationWarningEligible(p.status)) {
      continue;
    }
    if (!input.openClarificationProposalIds.has(p.proposalId)) continue;
    const end = resolveClarificationEndDate(
      p.proposalId,
      p.vendorId,
      input.closedAtByProposalId,
      input.closedAtByVendorId,
    );
    if (!isClarificationWarningActive(end, today)) continue;
    const closedAt = toEndDateIso(end);
    result.set(p.proposalId, {
      vendorName: p.vendorName,
      closedAt,
      warningMessage: buildProposalClarificationWarningMessage(closedAt),
    });
  }
  return result;
}

/** Open-clar row date wins; else invitation vendor date. */
export function resolveClarificationEndDate(
  proposalId: string,
  vendorId: string,
  endByProposalId: Map<string, Date | null> | undefined,
  endByVendorId: Map<string, Date | null>,
): Date | null {
  const fromOpenClar = endByProposalId?.get(proposalId);
  if (fromOpenClar != null) return fromOpenClar;
  return endByVendorId.get(vendorId) ?? null;
}

export function clarificationWarningListFromMap(
  warnings: Map<string, ClarificationWarningEntry>,
): ClarificationWarningEntry[] {
  return [...warnings.values()];
}

export function buildPageWarningFromMap(
  warnings: Map<string, ClarificationWarningEntry>,
): { isWarning: boolean; warningMessage: string | null } {
  const list = clarificationWarningListFromMap(warnings);
  return {
    isWarning: list.length > 0,
    warningMessage: buildPageClarificationWarningMessage(list),
  };
}

export function resolveSingleProposalClarificationWarning(input: {
  status: string | null | undefined;
  hasOpenClarification: boolean;
  closedAt: Date | null | undefined;
  today?: Date;
}): {
  isWarning: boolean;
  warningMessage: string | null;
  closedAt: string | null;
} {
  if (!isProposalClarificationWarningEligible(input.status)) {
    return { isWarning: false, warningMessage: null, closedAt: null };
  }
  if (!input.hasOpenClarification) {
    return { isWarning: false, warningMessage: null, closedAt: null };
  }
  const today = input.today ?? new Date();
  if (!isClarificationWarningActive(input.closedAt, today)) {
    return { isWarning: false, warningMessage: null, closedAt: null };
  }
  const closedAt = toEndDateIso(input.closedAt);
  return {
    isWarning: true,
    warningMessage: buildProposalClarificationWarningMessage(closedAt),
    closedAt,
  };
}

/**
 * Open clarification still within (or without) its end date → show FE warning.
 * Past end date: not warned here (approver can proceed without soft-block).
 */
export function isClarificationWarningActive(
  closedAt: Date | null | undefined,
  today: Date = new Date(),
): boolean {
  if (!closedAt) return true;
  return toUtcDateOnly(closedAt) >= toUtcDateOnly(today);
}

export function buildProposalClarificationWarningMessage(
  endDateIso: string | null,
): string {
  if (endDateIso) {
    return `Clarification pending until ${endDateIso}`;
  }
  return 'Clarification pending';
}

export function buildPageClarificationWarningMessage(
  warnings: Array<{ vendorName: string | null; closedAt: string | null }>,
): string | null {
  if (warnings.length === 0) return null;
  if (warnings.length === 1) {
    const w = warnings[0]!;
    const name = w.vendorName?.trim() || 'a proposal';
    if (w.closedAt) {
      return `Clarification pending for ${name} (until ${w.closedAt}).`;
    }
    return `Clarification pending for ${name}.`;
  }
  return `Clarification pending for ${warnings.length} proposals before their deadlines.`;
}

export function toEndDateIso(value: Date | null | undefined): string | null {
  return value ? dateOnlyIso(value) : null;
}

export { CLARIFICATION_STATUS };

