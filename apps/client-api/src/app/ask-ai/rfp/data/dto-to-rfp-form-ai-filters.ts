/**
 * Map Ask AI RFP list params → jsonb filters + tab array for reports.get_rfp_form_ai.
 * Drops keys marked no-mapping. Does not inject email.
 */

import type { ListRfpsAskAiRequestDto } from './dto/list-rfps-ask-ai.request.dto.js';
import {
  RFP_LEVEL_STATUS_FILTER_SET,
  RFP_STATUS_FILTER_SET,
  parseAskAiStatusList,
} from '../chat/rfp-ask-ai-status.js';

export const ASK_AI_DEFAULT_PAGE_SIZE = 10;
export const ASK_AI_MAX_PAGE_SIZE = 100;

/** Canonical tab names the SQL function stores after alias normalization. */
export const RFP_ASK_AI_TABS = [
  'myRequest',
  'teamRequest',
  'pendingApproval',
  'approvedRequest',
] as const;

export type RfpAskAiTab = (typeof RFP_ASK_AI_TABS)[number];

/** Non-JSON columns allowed by reports.get_rfp_form_ai p_sort_columns. */
export const RFP_ASK_AI_SORT_COLUMNS = [
  'rfpSubmissionId',
  'rfpNumber',
  'title',
  'rfpStatus',
  'rfpCategory',
  'rfpType',
  'priority',
  'requestorName',
  'requestorEmail',
  'RfpDepartmentName',
  'budgetType',
  'budgetValue',
  'budgetMin',
  'budgetMax',
  'budgetCurrency',
  'taxIncluded',
  'submissionStartDate',
  'submissionDeadline',
  'evaluationStartDate',
  'rfpNumberEndsWith',
  'tabType',
  'workflowSetupName',
  'workflowSetupStatus',
  'setupLevelOrder',
  'approverType',
  'conditionMatch',
  'levelDelegationApproval',
  'delegationApproverId',
  'delegationApproverEmail',
  'delegationApproverName',
  'workflowLevelStatus',
  'roleName',
  'SubmissionApprovalDepartmentName',
  'approverUserName',
  'approverUserEmail',
  'isFinalApprover',
  'groupApprovalResolution',
  'actionAt',
  'approvalComments',
  'isCompleteStep',
  'esign',
  'witnessSign',
  'isDelegated',
  'finalApproverRoleContains',
  'currentRoleContains',
  'isCurrentApprover',
  'approvalLevelCountMin',
  'approvalLevelCountMax',
  'involvement',
  'subsetApprovalStatus',
  'subsetApproverEmail',
  'subsetApproverName',
  'workflowApproverEmail',
  'workflowApproverName',
  'levelForceCompletedByAdmin',
  'levelActionSource',
  'proposalCount',
  'submittedProposalCount',
  'clarificationQuestionsCount',
  'openClarificationCount',
  'clarificationAnsweredCount',
  'vendorInvitationSent',
  'proposalEvaluationStarted',
  'cancellationComments',
  'createdAt',
  'updatedAt',
  'isActive',
  'hasRfpDocuments',
  'documentCount',
] as const;

export type RfpAskAiSortColumn = (typeof RFP_ASK_AI_SORT_COLUMNS)[number];

const SORT_BY_LOWER = new Map<string, RfpAskAiSortColumn>(
  RFP_ASK_AI_SORT_COLUMNS.map((column) => [column.toLowerCase(), column]),
);

const TAB_ALIAS: Record<string, RfpAskAiTab> = {
  myrequest: 'myRequest',
  myrequests: 'myRequest',
  teamrequest: 'teamRequest',
  teamrequests: 'teamRequest',
  pendingapproval: 'pendingApproval',
  pendingrequest: 'pendingApproval',
  pendingrequests: 'pendingApproval',
  approvedrequest: 'approvedRequest',
  approvedrequests: 'approvedRequest',
  approved: 'approvedRequest',
};

export const ALLOWED_FILTER_KEYS = new Set<string>([
  'rfpSubmissionId',
  'rfpNumber',
  'title',
  'rfpStatus',
  'rfpCategory',
  'rfpType',
  'priority',
  'rfpNumberEndsWith',
  'requestorName',
  'requestorEmail',
  'RfpDepartmentName',
  'budgetType',
  'budgetValue',
  'budgetMin',
  'budgetMax',
  'budgetCurrency',
  'taxIncluded',
  'submissionStartDate',
  'submissionStartDateFrom',
  'submissionStartDateTo',
  'submissionDeadline',
  'submissionDeadlineFrom',
  'submissionDeadlineTo',
  'createdAt',
  'createdAtFrom',
  'createdAtTo',
  'updatedAt',
  'updatedAtFrom',
  'updatedAtTo',
  'actionAt',
  'actionAtFrom',
  'actionAtTo',
  'workflowSetupName',
  'workflowSetupStatus',
  'setupLevelOrder',
  'approverType',
  'levelDelegationApproval',
  'workflowLevelStatus',
  'roleName',
  'isFinalApprover',
  'isCurrentApprover',
  'isDelegated',
  'groupApprovalResolution',
  'approvalComments',
  'isCompleteStep',
  'esign',
  'witnessSign',
  'approvalLevelCount',
  'approvalLevelCountMin',
  'approvalLevelCountMax',
  'workflowApproverEmail',
  'workflowApproverName',
  'proposalCount',
  'proposalCountMin',
  'proposalCountMax',
  'submittedProposalCount',
  'submittedProposalCountMin',
  'submittedProposalCountMax',
  'proposalId',
  'clarificationQuestionsCount',
  'clarificationQuestionsCountMin',
  'clarificationQuestionsCountMax',
  'openClarificationCount',
  'openClarificationCountMin',
  'openClarificationCountMax',
  'clarificationAnsweredCount',
  'clarificationAnsweredCountMin',
  'clarificationAnsweredCountMax',
  'hasRfpDocuments',
  'documentCount',
  'documentCountMin',
  'documentCountMax',
  'cancellationComments',
]);

const STATUS_KEYS: Record<string, ReadonlySet<string>> = {
  rfpStatus: RFP_STATUS_FILTER_SET,
  workflowLevelStatus: RFP_LEVEL_STATUS_FILTER_SET,
};

const UUID_KEYS = new Set(['rfpSubmissionId', 'proposalId']);

const NUMERIC_KEYS = new Set([
  'budgetValue',
  'budgetMin',
  'budgetMax',
  'setupLevelOrder',
  'approvalLevelCount',
  'approvalLevelCountMin',
  'approvalLevelCountMax',
  'proposalCount',
  'proposalCountMin',
  'proposalCountMax',
  'submittedProposalCount',
  'submittedProposalCountMin',
  'submittedProposalCountMax',
  'clarificationQuestionsCount',
  'clarificationQuestionsCountMin',
  'clarificationQuestionsCountMax',
  'openClarificationCount',
  'openClarificationCountMin',
  'openClarificationCountMax',
  'clarificationAnsweredCount',
  'clarificationAnsweredCountMin',
  'clarificationAnsweredCountMax',
  'documentCount',
  'documentCountMin',
  'documentCountMax',
]);

const BOOLEAN_KEYS = new Set([
  'taxIncluded',
  'levelDelegationApproval',
  'isFinalApprover',
  'isCurrentApprover',
  'isDelegated',
  'isCompleteStep',
  'esign',
  'witnessSign',
  'hasRfpDocuments',
]);

export type RfpFormAiFilterValue = string | number | boolean | string[];

function trim(raw: unknown): string | undefined {
  const t = String(raw ?? '').trim();
  return t ? t : undefined;
}

function listOf(raw: unknown): string[] {
  const items = Array.isArray(raw) ? raw : raw == null ? [] : [raw];
  return items
    .flatMap((v) => String(v).split(','))
    .map((s) => s.trim())
    .filter(Boolean);
}

function parseNum(raw: unknown): number | undefined {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  const s = trim(raw);
  if (!s || !/^-?\d+(\.\d+)?$/.test(s)) return undefined;
  const n = Number(s);
  return Number.isFinite(n) ? n : undefined;
}

function parseBool(raw: unknown): boolean | undefined {
  if (typeof raw === 'boolean') return raw;
  const s = trim(raw)?.toLowerCase();
  if (s === 'true' || s === '1') return true;
  if (s === 'false' || s === '0') return false;
  return undefined;
}

export function resolveAskAiPage(query: { page?: string; pageSize?: string }): {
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

/** null = omit tabs (SQL uses every tab the email is allowed). Unknown tokens dropped. */
export function resolveAskAiTabs(raw: unknown): RfpAskAiTab[] | null {
  const tokens = listOf(raw).map((s) => s.toLowerCase().replace(/\s+/g, ''));
  if (!tokens.length) return null;
  const out: RfpAskAiTab[] = [];
  const seen = new Set<string>();
  for (const token of tokens) {
    const tab = TAB_ALIAS[token];
    if (!tab || seen.has(tab)) continue;
    seen.add(tab);
    out.push(tab);
  }
  return out.length ? out : null;
}

/** One direction for every column. Empty columns means SQL's default createdAt order. */
export function resolveAskAiSort(query: {
  sortColumns?: string;
  sortOrder?: string;
}): { columns: RfpAskAiSortColumn[] | null; order: 'ASC' | 'DESC' } {
  const order = query.sortOrder?.trim().toUpperCase() === 'ASC' ? 'ASC' : 'DESC';
  const columns: RfpAskAiSortColumn[] = [];
  const seen = new Set<string>();
  for (const token of listOf(query.sortColumns)) {
    const column = SORT_BY_LOWER.get(token.toLowerCase());
    if (!column || seen.has(column)) continue;
    seen.add(column);
    columns.push(column);
  }
  return { columns: columns.length ? columns : null, order };
}

export function dtoToRfpFormAiFilters(
  query: ListRfpsAskAiRequestDto,
): Record<string, RfpFormAiFilterValue> {
  const out: Record<string, RfpFormAiFilterValue> = {};
  for (const [key, value] of Object.entries(query)) {
    if (
      key === 'page' ||
      key === 'pageSize' ||
      key === 'tabTypes' ||
      key === 'sortColumns' ||
      key === 'sortOrder'
    ) {
      continue;
    }
    if (!ALLOWED_FILTER_KEYS.has(key) || value == null || value === '') continue;

    const allowed = STATUS_KEYS[key];
    if (allowed) {
      const statuses = parseAskAiStatusList(value, allowed);
      if (statuses.length === 1) out[key] = statuses[0]!;
      else if (statuses.length > 1) out[key] = statuses;
      continue;
    }
    if (UUID_KEYS.has(key)) {
      const ids = listOf(value);
      if (ids.length === 1) out[key] = ids[0]!;
      else if (ids.length > 1) out[key] = ids;
      continue;
    }
    if (NUMERIC_KEYS.has(key)) {
      const n = parseNum(value);
      if (n != null) out[key] = n;
      continue;
    }
    if (BOOLEAN_KEYS.has(key)) {
      const b = parseBool(value);
      if (b != null) out[key] = b;
      continue;
    }
    const text = trim(value);
    if (text) out[key] = text;
  }
  return out;
}
