/**
 * Map Ask AI proposal list DTO → jsonb filters for reports.get_proposal_form_ai.
 * ALLOWED_FILTER_KEYS ⊆ SQL allowlist (exact spelling). Email is p_email, not a filter.
 * Clarification Min/Max are SQL filters (V38).
 */

import type { ListProposalsAskAiRequestDto } from './dto/list-proposals-ask-ai.request.dto.js';
import {
  APPROVAL_STATUS_FILTER_SET,
  EVALUATION_STATUS_FILTER_SET,
  INVITATION_STATUS_FILTER_SET,
  PROPOSAL_STATUS_FILTER_SET,
  parseAskAiStatusList,
} from '../chat/proposal-ask-ai-status.js';

/** Scalar columns p_sort_columns accepts (JSON blobs excluded). */
export const PROPOSAL_ASK_AI_SORT_COLUMNS = [
  'proposalSubmissionId',
  'proposalCode',
  'proposalStatus',
  'proposalSubmissionDate',
  'withdrawDate',
  'declinedDate',
  'withdrawReason',
  'proposalAmount',
  'currency',
  'showPricingCriteria',
  'vendorRepresentativeName',
  'vendorRepresentativeEmail',
  'vendorName',
  'vendorCode',
  'rfpNumber',
  'rfpName',
  'vendorInvitationSent',
  'proposalEvaluationStarted',
  'invitationStatus',
  'invitationAt',
  'viewedAt',
  'respondedAt',
  'declinedAt',
  'declineReason',
  'clarificationEndDate',
  'evaluationStatus',
  'recommendation',
  'evaluationSubmittedDate',
  'evaluationCompletedAt',
  'proposalEvaluationApproverName',
  'proposalEvaluationApproverEmail',
  'evaluatorDepartmentName',
  'evaluatorDepartmentCode',
  'approvalStatus',
  'isProposalEvaluation',
  'roleName',
  'levelOrder',
  'isFinalApprover',
  'hasDelegation',
  'isDelegated',
  'delegateUserName',
  'delegateUserEmail',
  'isCurrentApprover',
  'score',
  'evaluationApprovalCount',
  'levelCompletedDate',
  'isAwarded',
  'awardedDate',
  'contractCode',
  'proposalCodeEndsWith',
  'proposalDocumentCount',
  'hasProposalDocuments',
  'clarificationCount',
  'openClarificationCount',
  'answeredClarificationCount',
  'evaluationStartDate',
] as const;

export type ProposalAskAiSortColumn = (typeof PROPOSAL_ASK_AI_SORT_COLUMNS)[number];

const SORT_BY_LOWER = new Map<string, ProposalAskAiSortColumn>(
  PROPOSAL_ASK_AI_SORT_COLUMNS.map((column) => [column.toLowerCase(), column]),
);

/**
 * Filter keys Nest may send (SQL allowlist, including clarification Min/Max).
 * Dropped vs older Nest: vendorId, rfpSubmissionId, evaluatorDepartmentId,
 * contractSubmissionId, proposalAmountGt/Lt (SQL has Min/Max only).
 */
export const ALLOWED_FILTER_KEYS = new Set<string>([
  'proposalSubmissionId',
  'proposalCode',
  'proposalStatus',
  'proposalAmount',
  'proposalAmountMin',
  'proposalAmountMax',
  'currency',
  'showPricingCriteria',
  'vendorName',
  'vendorCode',
  'vendorRepresentativeName',
  'vendorRepresentativeEmail',
  'rfpNumber',
  'rfpName',
  'invitationStatus',
  'evaluationStatus',
  'recommendation',
  'proposalEvaluationApproverEmail',
  'proposalEvaluationApproverName',
  'evaluatorDepartmentName',
  'evaluatorDepartmentCode',
  'approvalStatus',
  'roleName',
  'levelOrder',
  'isProposalEvaluation',
  'isFinalApprover',
  'hasDelegation',
  'isDelegated',
  'delegateUserName',
  'delegateUserEmail',
  'isCurrentApprover',
  'score',
  'evaluationApprovalCount',
  'isAwarded',
  'contractCode',
  'proposalCodeEndsWith',
  'proposalDocumentCount',
  'hasProposalDocuments',
  'clarificationCount',
  'clarificationCountMin',
  'clarificationCountMax',
  'openClarificationCount',
  'openClarificationCountMin',
  'openClarificationCountMax',
  'answeredClarificationCount',
  'answeredClarificationCountMin',
  'answeredClarificationCountMax',
  'withdrawReason',
  'declineReason',
  'vendorInvitationSent',
  'proposalEvaluationStarted',
  'proposalSubmissionDate',
  'proposalSubmissionDateFrom',
  'proposalSubmissionDateTo',
  'clarificationEndDate',
  'clarificationEndDateFrom',
  'clarificationEndDateTo',
  'evaluationStartDate',
  'evaluationStartDateFrom',
  'evaluationStartDateTo',
  'evaluationSubmittedDate',
  'evaluationSubmittedDateFrom',
  'evaluationSubmittedDateTo',
  'evaluationCompletedAt',
  'evaluationCompletedAtFrom',
  'evaluationCompletedAtTo',
  'levelCompletedDate',
  'levelCompletedDateFrom',
  'levelCompletedDateTo',
  'awardedDate',
  'awardedDateFrom',
  'awardedDateTo',
  'respondedAt',
  'respondedAtFrom',
  'respondedAtTo',
  'invitationAt',
  'invitationAtFrom',
  'invitationAtTo',
  'viewedAt',
  'viewedAtFrom',
  'viewedAtTo',
  'declinedAt',
  'declinedAtFrom',
  'declinedAtTo',
  'withdrawDate',
  'withdrawDateFrom',
  'withdrawDateTo',
  'declinedDate',
  'declinedDateFrom',
  'declinedDateTo',
]);

const STATUS_FILTER_ALLOWED: Record<string, ReadonlySet<string>> = {
  proposalStatus: PROPOSAL_STATUS_FILTER_SET,
  invitationStatus: INVITATION_STATUS_FILTER_SET,
  evaluationStatus: EVALUATION_STATUS_FILTER_SET,
  approvalStatus: APPROVAL_STATUS_FILTER_SET,
};

const UUID_ARRAY_KEYS = new Set(['proposalSubmissionId']);

const NUMERIC_FILTER_KEYS = new Set([
  'proposalAmount',
  'proposalAmountMin',
  'proposalAmountMax',
  'levelOrder',
  'score',
  'evaluationApprovalCount',
  'proposalDocumentCount',
  'clarificationCount',
  'clarificationCountMin',
  'clarificationCountMax',
  'openClarificationCount',
  'openClarificationCountMin',
  'openClarificationCountMax',
  'answeredClarificationCount',
  'answeredClarificationCountMin',
  'answeredClarificationCountMax',
]);

const BOOLEAN_FILTER_KEYS = new Set([
  'showPricingCriteria',
  'isProposalEvaluation',
  'isFinalApprover',
  'hasDelegation',
  'isDelegated',
  'isCurrentApprover',
  'isAwarded',
  'hasProposalDocuments',
]);

export type ProposalFormAiFilterValue =
  | string
  | number
  | boolean
  | string[];

/** Default page size — matches SQL get_proposal_form_ai DEFAULT 10. */
export const ASK_AI_DEFAULT_PAGE_SIZE = 10;
export const ASK_AI_MAX_PAGE_SIZE = 100;

function trim(raw: string | undefined): string | undefined {
  const t = raw?.trim();
  return t ? t : undefined;
}

function listOf(raw: unknown, splitCommas = true): string[] {
  const items = Array.isArray(raw) ? raw : raw == null ? [] : [raw];
  return items
    .flatMap((v) => (splitCommas ? String(v).split(',') : [String(v)]))
    .map((s) => s.trim())
    .filter(Boolean);
}

function parseFilterNumber(raw: unknown): number | undefined {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  const s = trim(String(raw));
  if (!s || !/^-?\d+(\.\d+)?$/.test(s)) return undefined;
  const n = Number(s);
  return Number.isFinite(n) ? n : undefined;
}

function parseFilterBoolean(raw: unknown): boolean | undefined {
  if (typeof raw === 'boolean') return raw;
  const s = trim(String(raw))?.toLowerCase();
  if (s === 'true' || s === '1') return true;
  if (s === 'false' || s === '0') return false;
  return undefined;
}

export function resolveAskAiPage(query: ListProposalsAskAiRequestDto): {
  page: number;
  pageSize: number;
} {
  const page = Math.max(1, Number(query.page) || 1);
  const rawSize = Number(query.pageSize);
  const pageSize = Number.isFinite(rawSize)
    ? Math.min(ASK_AI_MAX_PAGE_SIZE, Math.max(1, rawSize))
    : ASK_AI_DEFAULT_PAGE_SIZE;
  return { page, pageSize };
}

/** One direction for every column. Empty columns → SQL default proposalSubmissionDate DESC. */
export function resolveAskAiSort(query: {
  sortColumns?: string;
  sortOrder?: string;
}): { columns: ProposalAskAiSortColumn[] | null; order: 'ASC' | 'DESC' } {
  const order = query.sortOrder?.trim().toUpperCase() === 'ASC' ? 'ASC' : 'DESC';
  const columns: ProposalAskAiSortColumn[] = [];
  const seen = new Set<string>();
  for (const token of listOf(query.sortColumns)) {
    const column = SORT_BY_LOWER.get(token.toLowerCase());
    if (!column || seen.has(column)) continue;
    seen.add(column);
    columns.push(column);
  }
  return { columns: columns.length ? columns : null, order };
}

/**
 * Build jsonb object for get_proposal_form_ai (without session email).
 * Unknown / deferred keys are dropped.
 */
export function dtoToProposalFormAiFilters(
  query: ListProposalsAskAiRequestDto,
): Record<string, ProposalFormAiFilterValue> {
  const out: Record<string, ProposalFormAiFilterValue> = {};
  const raw = query as Record<string, unknown>;

  for (const [key, value] of Object.entries(raw)) {
    if (
      key === 'page' ||
      key === 'pageSize' ||
      key === 'sortColumns' ||
      key === 'sortOrder' ||
      key === 'rfpSubmissionId'
    ) {
      continue;
    }
    if (!ALLOWED_FILTER_KEYS.has(key) || value == null || value === '') continue;

    if (UUID_ARRAY_KEYS.has(key)) {
      const ids = listOf(value, true);
      if (ids.length === 1) out[key] = ids[0]!;
      else if (ids.length > 1) out[key] = ids;
      continue;
    }

    const statusAllowed = STATUS_FILTER_ALLOWED[key];
    if (statusAllowed) {
      const statuses = parseAskAiStatusList(value, statusAllowed);
      if (statuses.length === 1) out[key] = statuses[0]!;
      else if (statuses.length > 1) out[key] = statuses;
      continue;
    }

    if (NUMERIC_FILTER_KEYS.has(key)) {
      const n = parseFilterNumber(value);
      if (n !== undefined) out[key] = n;
      continue;
    }

    if (BOOLEAN_FILTER_KEYS.has(key)) {
      const b = parseFilterBoolean(value);
      if (b !== undefined) out[key] = b;
      continue;
    }

    if (typeof value === 'boolean' || typeof value === 'number') {
      out[key] = value;
      continue;
    }

    const s = trim(String(value));
    if (!s) continue;
    if (key === 'vendorInvitationSent' || key === 'proposalEvaluationStarted') {
      out[key] = s.toLowerCase();
      continue;
    }
    out[key] = s;
  }

  return out;
}
