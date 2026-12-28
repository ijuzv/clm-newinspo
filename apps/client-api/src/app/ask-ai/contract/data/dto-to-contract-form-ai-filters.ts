/**
 * Map Ask AI contract list params → jsonb filters + tab array for reports.get_contract_form_ai.
 * Drops keys marked no-mapping and the deferred payloads. Does not inject email.
 */

import type { ListContractsAskAiRequestDto } from './dto/list-contracts-ask-ai.request.dto.js';
import {
  FORM_STATUS_FILTER_SET,
  REPOSITORY_STATUS_FILTER_SET,
  WORKFLOW_STATUS_FILTER_SET,
  parseAskAiStatusList,
} from '../chat/contract-ask-ai-status.js';

export const ASK_AI_DEFAULT_PAGE_SIZE = 10;
export const ASK_AI_MAX_PAGE_SIZE = 100;

/** Tab names reports.get_contract_form_ai accepts. contractRepository is not a tab. */
export const CONTRACT_ASK_AI_TABS = [
  'myRequest',
  'teamRequest',
  'pendingApproval',
  'approvedRequest',
  'esignInitiated',
  'contractRepositoryMy',
  'contractRepositoryTeam',
] as const;

/** Scalar columns the function accepts in p_sort_columns. JSON columns are excluded. */
export const CONTRACT_ASK_AI_SORT_COLUMNS = [
  'submissionId',
  'formSubmissionsCode',
  'formSubmissionStatus',
  'title',
  'formTypeCode',
  'formTypeName',
  'createdSource',
  'requestorName',
  'requestorEmail',
  'vendorName',
  'vendorCode',
  'FormSubmissionDepartmentName',
  'FormSubmissionDepartmentCode',
  'budgetValue',
  'budgetMin',
  'budgetMax',
  'budgetCurrency',
  'contractStartDate',
  'contractEndDate',
  'renewalWindowDays',
  'renewalDaysLeft',
  'canRenew',
  'formSubmissionCodeEndsWith',
  'contractCodeEndsWith',
  'tabType',
  'levelOrder',
  'approverType',
  'levelDelegationApproval',
  'delegationApproverId',
  'delegationApproverEmail',
  'delegationApproverName',
  'workflowStatus',
  'roleName',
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
  'contractCode',
  'contractName',
  'contractRepositoryStatus',
  'inContractRepository',
  'parentContractCode',
  'parentContractName',
  'parentContractStatus',
  'parentSubmissionId',
  'hasParentContract',
  'linkedContractCount',
  'hasLinkedContracts',
  'aiDocumentCount',
  'msa',
  'msaType',
  'hasSupportingDocuments',
  'supportingDocumentCount',
  'counterpartySign',
  'fieldCount',
  'formTemplateFieldCount',
  'createdAt',
  'updatedAt',
  'isActive',
] as const;

export type ContractAskAiSortColumn = (typeof CONTRACT_ASK_AI_SORT_COLUMNS)[number];

const SORT_BY_LOWER = new Map<string, ContractAskAiSortColumn>(
  CONTRACT_ASK_AI_SORT_COLUMNS.map((column) => [column.toLowerCase(), column]),
);

export type ContractAskAiTab = (typeof CONTRACT_ASK_AI_TABS)[number];

const TAB_BY_LOWER = new Map<string, ContractAskAiTab>(
  CONTRACT_ASK_AI_TABS.map((tab) => [tab.toLowerCase(), tab]),
);

export const ALLOWED_FILTER_KEYS = new Set<string>([
  'submissionId',
  'formSubmissionsCode',
  'formSubmissionStatus',
  'title',
  'formTypeCode',
  'formTypeName',
  'createdSource',
  'requestorName',
  'requestorEmail',
  'vendorName',
  'vendorCode',
  'FormSubmissionDepartmentName',
  'FormSubmissionDepartmentCode',
  'budgetValue',
  'budgetMin',
  'budgetMax',
  'budgetCurrency',
  'contractStartDate',
  'contractStartDateFrom',
  'contractStartDateTo',
  'contractEndDate',
  'contractEndDateFrom',
  'contractEndDateTo',
  'renewalWindowDays',
  'renewalDaysLeft',
  'canRenew',
  'formSubmissionCodeEndsWith',
  'contractCodeEndsWith',
  'levelOrder',
  'levelDelegationApproval',
  'workflowStatus',
  'roleName',
  'approverUserName',
  'approverUserEmail',
  'isFinalApprover',
  'groupApprovalResolution',
  'actionAt',
  'actionAtFrom',
  'actionAtTo',
  'isCompleteStep',
  'esign',
  'witnessSign',
  'isDelegated',
  'isCurrentApprover',
  'approvalLevelCountMin',
  'approvalLevelCountMax',
  'workflowApproverEmail',
  'workflowApproverName',
  'contractCode',
  'contractName',
  'contractRepositoryStatus',
  'inContractRepository',
  'parentContractCode',
  'parentContractName',
  'parentContractStatus',
  'parentSubmissionId',
  'hasParentContract',
  'linkedContractCount',
  'hasLinkedContracts',
  'msa',
  'msaType',
  'hasSupportingDocuments',
  'supportingDocumentCount',
  'counterpartySign',
  'createdAt',
  'createdAtFrom',
  'createdAtTo',
  'updatedAt',
  'updatedAtFrom',
  'updatedAtTo',
]);

const STATUS_KEYS: Record<string, ReadonlySet<string>> = {
  formSubmissionStatus: FORM_STATUS_FILTER_SET,
  workflowStatus: WORKFLOW_STATUS_FILTER_SET,
  contractRepositoryStatus: REPOSITORY_STATUS_FILTER_SET,
  parentContractStatus: REPOSITORY_STATUS_FILTER_SET,
};

const UUID_KEYS = new Set(['submissionId', 'parentSubmissionId']);

const NUMERIC_KEYS = new Set([
  'budgetValue',
  'budgetMin',
  'budgetMax',
  'renewalWindowDays',
  'renewalDaysLeft',
  'levelOrder',
  'approvalLevelCountMin',
  'approvalLevelCountMax',
  'linkedContractCount',
  'supportingDocumentCount',
]);

const BOOLEAN_KEYS = new Set([
  'canRenew',
  'levelDelegationApproval',
  'isFinalApprover',
  'isCompleteStep',
  'esign',
  'witnessSign',
  'isDelegated',
  'isCurrentApprover',
  'inContractRepository',
  'hasParentContract',
  'hasLinkedContracts',
  'msa',
  'hasSupportingDocuments',
  'counterpartySign',
]);

export type ContractFormAiFilterValue = string | number | boolean | string[];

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

const REPOSITORY_BOTH: ContractAskAiTab[] = ['contractRepositoryMy', 'contractRepositoryTeam'];

/** null = omit tabs (SQL uses every tab the email is allowed). Unknown tokens dropped. */
export function resolveAskAiTabs(raw: unknown): ContractAskAiTab[] | null {
  const tokens = listOf(raw);
  if (!tokens.length) return null;
  const out: ContractAskAiTab[] = [];
  const seen = new Set<string>();
  const push = (tab: ContractAskAiTab) => {
    if (seen.has(tab)) return;
    seen.add(tab);
    out.push(tab);
  };
  for (const token of tokens) {
    const lower = token.toLowerCase();
    if (lower === 'contractrepository') {
      REPOSITORY_BOTH.forEach(push);
      continue;
    }
    const tab = TAB_BY_LOWER.get(lower);
    if (tab) push(tab);
  }
  return out.length ? out : null;
}

/** One direction for every column. Empty columns means SQL's default createdAt order. */
export function resolveAskAiSort(query: {
  sortColumns?: string;
  sortOrder?: string;
}): { columns: ContractAskAiSortColumn[] | null; order: 'ASC' | 'DESC' } {
  const order = query.sortOrder?.trim().toUpperCase() === 'ASC' ? 'ASC' : 'DESC';
  const columns: ContractAskAiSortColumn[] = [];
  const seen = new Set<string>();
  for (const token of listOf(query.sortColumns)) {
    const column = SORT_BY_LOWER.get(token.toLowerCase());
    if (!column || seen.has(column)) continue;
    seen.add(column);
    columns.push(column);
  }
  return { columns: columns.length ? columns : null, order };
}

export function dtoToContractFormAiFilters(
  query: ListContractsAskAiRequestDto,
): Record<string, ContractFormAiFilterValue> {
  const out: Record<string, ContractFormAiFilterValue> = {};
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
