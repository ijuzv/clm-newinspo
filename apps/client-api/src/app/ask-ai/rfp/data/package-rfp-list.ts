/**
 * Collapse get_rfp_form_ai level rows into one item per RFP.
 * Level filters only choose which RFPs match; SQL still returns every level.
 */

import { readAskAiBudgetSum } from '../../ask-ai-budget-sum.js';
import {
  visibleRfpLevelStatus,
  visibleRfpStatus,
} from '../chat/rfp-ask-ai-status.js';
import type { RfpFormAiFilterValue } from './dto-to-rfp-form-ai-filters.js';

const LEVEL_FILTER_KEYS = [
  'isCurrentApprover',
  'isFinalApprover',
  'isDelegated',
  'roleName',
  'workflowLevelStatus',
  'workflowApproverEmail',
  'workflowApproverName',
  'actionAt',
  'actionAtFrom',
  'actionAtTo',
] as const;

export type RfpWorkflowLevel = {
  setupLevelOrder: number | null;
  workflowLevelStatus: string | null;
  roleName: string | null;
  approverType: string | null;
  workflowSetupName: string | null;
  isFinalApprover: boolean | null;
  isCurrentApprover: boolean | null;
  isDelegated: boolean | null;
  levelDelegationApproval: boolean | null;
  workflowApproverName: string | null;
  workflowApproverEmail: string | null;
  groupApprovalResolution: string | null;
  approvalComments: string | null;
  actionAt: string | null;
  isCompleteStep: boolean | null;
  esign: boolean | null;
  witnessSign: boolean | null;
  matchesAsk: boolean;
};

export type RfpAskAiItem = {
  rfpSubmissionId: string;
  rfpNumber: string | null;
  title: string | null;
  rfpStatus: string | null;
  rfpCategory: string | null;
  rfpType: string | null;
  priority: string | null;
  requestorName: string | null;
  requestorEmail: string | null;
  RfpDepartmentName: string | null;
  budgetType: string | null;
  budgetValue: number | null;
  budgetCurrency: string | null;
  taxIncluded: boolean | null;
  submissionStartDate: string | null;
  submissionDeadline: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  workflowSetupName: string | null;
  workflowSetupStatus: string | null;
  approvalLevelCountMin: number | null;
  approvalLevelCountMax: number | null;
  proposalCount: number | null;
  submittedProposalCount: number | null;
  proposalIds: string[];
  clarificationQuestionsCount: number | null;
  openClarificationCount: number | null;
  clarificationAnsweredCount: number | null;
  hasRfpDocuments: boolean | null;
  documentCount: number | null;
  cancellationComments: string | null;
  workflowLevels: RfpWorkflowLevel[];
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

function proposalIds(raw: unknown): string[] {
  let value = raw;
  if (typeof value === 'string') {
    try {
      value = JSON.parse(value);
    } catch {
      return [];
    }
  }
  if (!value || typeof value !== 'object') return [];
  const ids = (value as { proposalIds?: unknown }).proposalIds;
  if (!Array.isArray(ids)) return [];
  return ids.map((id) => String(id)).filter(Boolean);
}

function same(filter: RfpFormAiFilterValue, actual: string | number | boolean | null): boolean {
  if (Array.isArray(filter)) {
    return filter.some((v) => same(v, actual));
  }
  if (typeof filter === 'boolean') return actual === filter;
  if (typeof filter === 'number') return Number(actual) === filter;
  if (actual == null) return false;
  return String(actual).trim().toLowerCase() === filter.trim().toLowerCase();
}

function day(value: string | null): string | null {
  return value ? value.slice(0, 10) : null;
}

function levelMatches(
  level: RfpWorkflowLevel,
  filters: Record<string, RfpFormAiFilterValue>,
): boolean {
  const checks: Array<[string, string | number | boolean | null]> = [
    ['isCurrentApprover', level.isCurrentApprover],
    ['isFinalApprover', level.isFinalApprover],
    ['isDelegated', level.isDelegated],
    ['roleName', level.roleName],
    ['workflowLevelStatus', level.workflowLevelStatus],
    ['workflowApproverEmail', level.workflowApproverEmail],
    ['workflowApproverName', level.workflowApproverName],
    ['actionAt', day(level.actionAt)],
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

function embeddedLevels(raw: unknown): Record<string, unknown>[] | null {
  if (!Array.isArray(raw) || !raw.length) return null;
  if (!raw.every((row) => row && typeof row === 'object' && !Array.isArray(row))) return null;
  return raw as Record<string, unknown>[];
}

function toLevel(
  row: Record<string, unknown>,
  filters: Record<string, RfpFormAiFilterValue>,
  highlight: boolean,
): RfpWorkflowLevel {
  const level: RfpWorkflowLevel = {
    setupLevelOrder: num(row, 'setupLevelOrder'),
    workflowLevelStatus: visibleRfpLevelStatus(str(row, 'workflowLevelStatus')),
    roleName: str(row, 'roleName'),
    approverType: str(row, 'approverType'),
    workflowSetupName: str(row, 'workflowSetupName'),
    isFinalApprover: bool(row, 'isFinalApprover'),
    isCurrentApprover: bool(row, 'isCurrentApprover'),
    isDelegated: bool(row, 'isDelegated'),
    levelDelegationApproval: bool(row, 'levelDelegationApproval'),
    workflowApproverName: str(row, 'workflowApproverName'),
    workflowApproverEmail: str(row, 'workflowApproverEmail'),
    groupApprovalResolution: str(row, 'groupApprovalResolution'),
    approvalComments: str(row, 'approvalComments'),
    actionAt: str(row, 'actionAt'),
    isCompleteStep: bool(row, 'isCompleteStep'),
    esign: bool(row, 'esign'),
    witnessSign: bool(row, 'witnessSign'),
    matchesAsk: false,
  };
  level.matchesAsk = highlight && levelMatches(level, filters);
  return level;
}

export function packageRfpRows(
  rows: Record<string, unknown>[],
  filters: Record<string, RfpFormAiFilterValue> = {},
): {
  totalRfps: number;
  totalBudgetSum: number | null;
  items: RfpAskAiItem[];
} {
  const totalRfps = Number(rows[0]?.totalRowCount ?? 0);
  const totalBudgetSum = readAskAiBudgetSum(rows);
  const highlight = LEVEL_FILTER_KEYS.some((key) => filters[key] != null);
  const order: string[] = [];
  const groups = new Map<string, Record<string, unknown>[]>();
  for (const row of rows) {
    const id = str(row, 'rfpSubmissionId');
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
      rfpSubmissionId: id,
      rfpNumber: str(head, 'rfpNumber'),
      title: str(head, 'title'),
      rfpStatus: visibleRfpStatus(str(head, 'rfpStatus')),
      rfpCategory: str(head, 'rfpCategory'),
      rfpType: str(head, 'rfpType'),
      priority: str(head, 'priority'),
      requestorName: str(head, 'requestorName'),
      requestorEmail: str(head, 'requestorEmail'),
      RfpDepartmentName: str(head, 'RfpDepartmentName'),
      budgetType: str(head, 'budgetType'),
      budgetValue: num(head, 'budgetValue'),
      budgetCurrency: str(head, 'budgetCurrency'),
      taxIncluded: bool(head, 'taxIncluded'),
      submissionStartDate: str(head, 'submissionStartDate'),
      submissionDeadline: str(head, 'submissionDeadline'),
      createdAt: str(head, 'createdAt'),
      updatedAt: str(head, 'updatedAt'),
      workflowSetupName: str(head, 'workflowSetupName'),
      workflowSetupStatus: str(head, 'workflowSetupStatus'),
      approvalLevelCountMin: num(head, 'approvalLevelCountMin'),
      approvalLevelCountMax: num(head, 'approvalLevelCountMax'),
      proposalCount: num(head, 'proposalCount'),
      submittedProposalCount: num(head, 'submittedProposalCount'),
      proposalIds: proposalIds(head.proposals),
      clarificationQuestionsCount: num(head, 'clarificationQuestionsCount'),
      openClarificationCount: num(head, 'openClarificationCount'),
      clarificationAnsweredCount: num(head, 'clarificationAnsweredCount'),
      hasRfpDocuments: bool(head, 'hasRfpDocuments'),
      documentCount: num(head, 'documentCount'),
      cancellationComments: str(head, 'cancellationComments'),
      workflowLevels: group.flatMap((row) => {
        const embedded = embeddedLevels(row.workflowLevels);
        const sources = embedded ?? [row];
        return sources.map((source) => toLevel(source, filters, highlight));
      }),
    };
  });

  return {
    totalRfps: Number.isFinite(totalRfps) ? totalRfps : items.length,
    totalBudgetSum,
    items,
  };
}
