/**
 * Collapse get_contract_form_ai level rows into one item per contract request.
 * Level filters only choose which requests match; SQL still returns every level.
 */

import { readAskAiBudgetSum } from '../../ask-ai-budget-sum.js';
import {
  visibleFormSubmissionStatus,
  visibleRepositoryStatus,
  visibleWorkflowStatus,
} from '../chat/contract-ask-ai-status.js';
import type { ContractFormAiFilterValue } from './dto-to-contract-form-ai-filters.js';

const LEVEL_FILTER_KEYS = [
  'isCurrentApprover',
  'isFinalApprover',
  'isDelegated',
  'roleName',
  'workflowStatus',
  'workflowApproverEmail',
  'workflowApproverName',
  'approverUserName',
  'approverUserEmail',
  'actionAt',
  'actionAtFrom',
  'actionAtTo',
  'levelOrder',
] as const;

export type ContractWorkflowLevel = {
  levelOrder: number | null;
  levelDelegationApproval: boolean | null;
  workflowStatus: string | null;
  roleName: string | null;
  approverUserName: string | null;
  approverUserEmail: string | null;
  isFinalApprover: boolean | null;
  groupApprovalResolution: string | null;
  actionAt: string | null;
  approvalComments: string | null;
  isCompleteStep: boolean | null;
  esign: boolean | null;
  witnessSign: boolean | null;
  isDelegated: boolean | null;
  isCurrentApprover: boolean | null;
  workflowApproverEmail: string | null;
  workflowApproverName: string | null;
  matchesAsk: boolean;
};

export type ContractAskAiItem = {
  submissionId: string;
  formSubmissionsCode: string | null;
  formSubmissionStatus: string | null;
  title: string | null;
  formTypeCode: string | null;
  formTypeName: string | null;
  createdSource: string | null;
  requestorName: string | null;
  requestorEmail: string | null;
  vendorName: string | null;
  vendorCode: string | null;
  FormSubmissionDepartmentName: string | null;
  FormSubmissionDepartmentCode: string | null;
  budgetValue: number | null;
  budgetMin: number | null;
  budgetMax: number | null;
  budgetCurrency: string | null;
  contractStartDate: string | null;
  contractEndDate: string | null;
  renewalWindowDays: number | null;
  renewalDaysLeft: number | null;
  canRenew: boolean | null;
  formSubmissionCodeEndsWith: string | null;
  contractCodeEndsWith: string | null;
  approvalLevelCountMin: number | null;
  approvalLevelCountMax: number | null;
  contractCode: string | null;
  contractName: string | null;
  contractRepositoryStatus: string | null;
  inContractRepository: boolean | null;
  parentContractCode: string | null;
  parentContractName: string | null;
  parentContractStatus: string | null;
  parentSubmissionId: string | null;
  hasParentContract: boolean | null;
  linkedContractCount: number | null;
  hasLinkedContracts: boolean | null;
  aiDocuments: ContractAiDocument[];
  msa: boolean | null;
  msaType: string | null;
  hasSupportingDocuments: boolean | null;
  supportingDocumentCount: number | null;
  counterpartySign: boolean | null;
  createdAt: string | null;
  updatedAt: string | null;
  workflowLevels: ContractWorkflowLevel[];
};

export type ContractAiDocument = {
  filename: string | null;
  summary: string | null;
};

function str(row: Record<string, unknown>, key: string): string | null {
  const v = row[key];
  if (v == null || v === '') return null;
  if (v instanceof Date) return v.toISOString();
  return String(v);
}

function num(row: Record<string, unknown>, key: string): number | null {
  const v = row[key];
  if (v == null || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function bool(row: Record<string, unknown>, key: string): boolean | null {
  const v = row[key];
  if (v == null || v === '') return null;
  if (typeof v === 'boolean') return v;
  const s = String(v).toLowerCase();
  if (s === 'true') return true;
  if (s === 'false') return false;
  return null;
}

function aiDocuments(row: Record<string, unknown>): ContractAiDocument[] {
  const raw = row.aiDocumentSummary;
  let value: unknown = raw;
  if (typeof raw === 'string') {
    try {
      value = JSON.parse(raw);
    } catch {
      return [];
    }
  }
  const items = Array.isArray(value) ? value : value && typeof value === 'object' ? [value] : [];
  const out: ContractAiDocument[] = [];
  for (const item of items) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const filename = str(rec, 'filename') ?? str(rec, 'fileName');
    const summary = str(rec, 'summary');
    if (!filename && !summary) continue;
    out.push({ filename, summary });
  }
  return out;
}

function same(
  filter: ContractFormAiFilterValue,
  actual: string | number | boolean | null,
): boolean {
  if (Array.isArray(filter)) return filter.some((v) => same(v, actual));
  if (typeof filter === 'boolean') return actual === filter;
  if (typeof filter === 'number') return Number(actual) === filter;
  if (actual == null) return false;
  return String(actual).trim().toLowerCase() === filter.trim().toLowerCase();
}

function day(value: string | null): string | null {
  return value ? value.slice(0, 10) : null;
}

function levelMatches(
  level: ContractWorkflowLevel,
  filters: Record<string, ContractFormAiFilterValue>,
): boolean {
  const checks: Array<[string, string | number | boolean | null]> = [
    ['isCurrentApprover', level.isCurrentApprover],
    ['isFinalApprover', level.isFinalApprover],
    ['isDelegated', level.isDelegated],
    ['roleName', level.roleName],
    ['workflowStatus', level.workflowStatus],
    ['workflowApproverEmail', level.workflowApproverEmail],
    ['workflowApproverName', level.workflowApproverName],
    ['approverUserName', level.approverUserName],
    ['approverUserEmail', level.approverUserEmail],
    ['actionAt', day(level.actionAt)],
    ['levelOrder', level.levelOrder],
  ];
  if (
    !checks.every(([key, actual]) => {
      const filter = filters[key];
      return filter == null || same(filter, actual);
    })
  ) {
    return false;
  }
  const acted = day(level.actionAt);
  const from = filters.actionAtFrom;
  const to = filters.actionAtTo;
  if (typeof from === 'string' && (!acted || acted < from.slice(0, 10))) return false;
  if (typeof to === 'string' && (!acted || acted > to.slice(0, 10))) return false;
  return true;
}

function toLevel(
  row: Record<string, unknown>,
  filters: Record<string, ContractFormAiFilterValue>,
  highlight: boolean,
): ContractWorkflowLevel {
  const level: ContractWorkflowLevel = {
    levelOrder: num(row, 'levelOrder'),
    levelDelegationApproval: bool(row, 'levelDelegationApproval'),
    workflowStatus: visibleWorkflowStatus(str(row, 'workflowStatus')),
    roleName: str(row, 'roleName'),
    approverUserName: str(row, 'approverUserName'),
    approverUserEmail: str(row, 'approverUserEmail'),
    isFinalApprover: bool(row, 'isFinalApprover'),
    groupApprovalResolution: str(row, 'groupApprovalResolution'),
    actionAt: str(row, 'actionAt'),
    approvalComments: str(row, 'approvalComments'),
    isCompleteStep: bool(row, 'isCompleteStep'),
    esign: bool(row, 'esign'),
    witnessSign: bool(row, 'witnessSign'),
    isDelegated: bool(row, 'isDelegated'),
    isCurrentApprover: bool(row, 'isCurrentApprover'),
    workflowApproverEmail: str(row, 'workflowApproverEmail'),
    workflowApproverName: str(row, 'workflowApproverName'),
    matchesAsk: false,
  };
  level.matchesAsk = highlight && levelMatches(level, filters);
  return level;
}

export function packageContractRows(
  rows: Record<string, unknown>[],
  filters: Record<string, ContractFormAiFilterValue> = {},
): {
  totalContracts: number;
  totalBudgetSum: number | null;
  items: ContractAskAiItem[];
} {
  const totalContracts = Number(rows[0]?.totalRowCount ?? 0);
  const totalBudgetSum = readAskAiBudgetSum(rows);
  const highlight = LEVEL_FILTER_KEYS.some((key) => filters[key] != null);
  const order: string[] = [];
  const groups = new Map<string, Record<string, unknown>[]>();
  for (const row of rows) {
    const id = str(row, 'submissionId');
    if (!id) continue;
    const bucket = groups.get(id);
    if (bucket) bucket.push(row);
    else {
      groups.set(id, [row]);
      order.push(id);
    }
  }

  const items = order.map((id) => {
    const group = groups.get(id)!;
    const head = group[0]!;
    return {
      submissionId: id,
      formSubmissionsCode: str(head, 'formSubmissionsCode'),
      formSubmissionStatus: visibleFormSubmissionStatus(str(head, 'formSubmissionStatus')),
      title: str(head, 'title'),
      formTypeCode: str(head, 'formTypeCode'),
      formTypeName: str(head, 'formTypeName'),
      createdSource: str(head, 'createdSource'),
      requestorName: str(head, 'requestorName'),
      requestorEmail: str(head, 'requestorEmail'),
      vendorName: str(head, 'vendorName'),
      vendorCode: str(head, 'vendorCode'),
      FormSubmissionDepartmentName: str(head, 'FormSubmissionDepartmentName'),
      FormSubmissionDepartmentCode: str(head, 'FormSubmissionDepartmentCode'),
      budgetValue: num(head, 'budgetValue'),
      budgetMin: num(head, 'budgetMin'),
      budgetMax: num(head, 'budgetMax'),
      budgetCurrency: str(head, 'budgetCurrency'),
      contractStartDate: day(str(head, 'contractStartDate')),
      contractEndDate: day(str(head, 'contractEndDate')),
      renewalWindowDays: num(head, 'renewalWindowDays'),
      renewalDaysLeft: num(head, 'renewalDaysLeft'),
      canRenew: bool(head, 'canRenew'),
      formSubmissionCodeEndsWith: str(head, 'formSubmissionCodeEndsWith'),
      contractCodeEndsWith: str(head, 'contractCodeEndsWith'),
      approvalLevelCountMin: num(head, 'approvalLevelCountMin'),
      approvalLevelCountMax: num(head, 'approvalLevelCountMax'),
      contractCode: str(head, 'contractCode'),
      contractName: str(head, 'contractName'),
      contractRepositoryStatus: visibleRepositoryStatus(str(head, 'contractRepositoryStatus')),
      inContractRepository: bool(head, 'inContractRepository'),
      parentContractCode: str(head, 'parentContractCode'),
      parentContractName: str(head, 'parentContractName'),
      parentContractStatus: visibleRepositoryStatus(str(head, 'parentContractStatus')),
      parentSubmissionId: str(head, 'parentSubmissionId'),
      hasParentContract: bool(head, 'hasParentContract'),
      linkedContractCount: num(head, 'linkedContractCount'),
      hasLinkedContracts: bool(head, 'hasLinkedContracts'),
      aiDocuments: aiDocuments(head),
      msa: bool(head, 'msa'),
      msaType: str(head, 'msaType'),
      hasSupportingDocuments: bool(head, 'hasSupportingDocuments'),
      supportingDocumentCount: num(head, 'supportingDocumentCount'),
      counterpartySign: bool(head, 'counterpartySign'),
      createdAt: str(head, 'createdAt'),
      updatedAt: str(head, 'updatedAt'),
      workflowLevels: group.map((row) => toLevel(row, filters, highlight)),
    };
  });

  return {
    totalContracts: Number.isFinite(totalContracts) ? totalContracts : items.length,
    totalBudgetSum,
    items,
  };
}
