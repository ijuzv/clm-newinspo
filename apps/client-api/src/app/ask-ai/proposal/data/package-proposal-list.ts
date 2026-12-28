/**
 * Collapse get_proposal_form_ai level rows into one item per proposal.
 * Level filters only choose which proposals match; SQL still returns every level.
 */

import { visibleApprovalStatus } from '../chat/proposal-ask-ai-status.js';
import type { ProposalFormAiFilterValue } from './dto-to-proposal-form-ai-filters.js';
import type { ProposalFormAiRowDto } from './dto/list-proposals-ask-ai.response.dto.js';

const LEVEL_FILTER_KEYS = [
  'isCurrentApprover',
  'isFinalApprover',
  'isDelegated',
  'roleName',
  'approvalStatus',
  'proposalEvaluationApproverEmail',
  'proposalEvaluationApproverName',
  'levelOrder',
  'levelCompletedDate',
  'levelCompletedDateFrom',
  'levelCompletedDateTo',
] as const;

export type ProposalWorkflowLevel = {
  levelOrder: number | null;
  roleName: string | null;
  approvalStatus: string | null;
  isFinalApprover: boolean | null;
  isCurrentApprover: boolean | null;
  isDelegated: boolean | null;
  hasDelegation: boolean | null;
  proposalEvaluationApproverName: string | null;
  proposalEvaluationApproverEmail: string | null;
  delegateUserName: string | null;
  delegateUserEmail: string | null;
  levelCompletedDate: string | null;
  matchesAsk: boolean;
};

function str(row: Record<string, unknown>, key: string): string | null {
  const v = row[key];
  if (v == null || v === '') return null;
  if (v instanceof Date) return v.toISOString();
  if (typeof v === 'string') return v;
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  return null;
}

function day(row: Record<string, unknown>, key: string): string | null {
  const v = row[key];
  if (v == null || v === '') return null;
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === 'string') return v.slice(0, 10);
  return null;
}

function num(row: Record<string, unknown>, key: string): number | null {
  const v = row[key];
  if (v == null || v === '') return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'bigint') return Number(v);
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

function json(row: Record<string, unknown>, key: string): unknown {
  const v = row[key];
  if (v == null) return null;
  if (typeof v === 'string') {
    try {
      return JSON.parse(v) as unknown;
    } catch {
      return v;
    }
  }
  return v;
}

function same(
  filter: ProposalFormAiFilterValue,
  actual: string | number | boolean | null,
): boolean {
  if (Array.isArray(filter)) return filter.some((v) => same(v, actual));
  if (typeof filter === 'boolean') return actual === filter;
  if (typeof filter === 'number') return Number(actual) === filter;
  if (actual == null) return false;
  return String(actual).trim().toLowerCase() === filter.trim().toLowerCase();
}

function dayOnly(value: string | null): string | null {
  return value ? value.slice(0, 10) : null;
}

function levelMatches(
  level: ProposalWorkflowLevel,
  filters: Record<string, ProposalFormAiFilterValue>,
): boolean {
  const checks: Array<[string, string | number | boolean | null]> = [
    ['isCurrentApprover', level.isCurrentApprover],
    ['isFinalApprover', level.isFinalApprover],
    ['isDelegated', level.isDelegated],
    ['roleName', level.roleName],
    ['approvalStatus', level.approvalStatus],
    ['proposalEvaluationApproverEmail', level.proposalEvaluationApproverEmail],
    ['proposalEvaluationApproverName', level.proposalEvaluationApproverName],
    ['levelOrder', level.levelOrder],
    ['levelCompletedDate', dayOnly(level.levelCompletedDate)],
  ];
  if (
    !checks.every(([key, actual]) => {
      const filter = filters[key];
      return filter == null || same(filter, actual);
    })
  ) {
    return false;
  }
  const acted = dayOnly(level.levelCompletedDate);
  const from = filters.levelCompletedDateFrom;
  const to = filters.levelCompletedDateTo;
  if (typeof from === 'string' && (!acted || acted < from.slice(0, 10))) return false;
  if (typeof to === 'string' && (!acted || acted > to.slice(0, 10))) return false;
  return true;
}

function toLevel(
  row: Record<string, unknown>,
  filters: Record<string, ProposalFormAiFilterValue>,
  highlight: boolean,
): ProposalWorkflowLevel {
  const level: ProposalWorkflowLevel = {
    levelOrder: num(row, 'levelOrder'),
    roleName: str(row, 'roleName'),
    approvalStatus: visibleApprovalStatus(str(row, 'approvalStatus')),
    isFinalApprover: bool(row, 'isFinalApprover'),
    isCurrentApprover: bool(row, 'isCurrentApprover'),
    isDelegated: bool(row, 'isDelegated'),
    hasDelegation: bool(row, 'hasDelegation'),
    proposalEvaluationApproverName: str(row, 'proposalEvaluationApproverName'),
    proposalEvaluationApproverEmail: str(row, 'proposalEvaluationApproverEmail'),
    delegateUserName: str(row, 'delegateUserName'),
    delegateUserEmail: str(row, 'delegateUserEmail'),
    levelCompletedDate: str(row, 'levelCompletedDate'),
    matchesAsk: false,
  };
  level.matchesAsk = highlight && levelMatches(level, filters);
  return level;
}

function toItem(
  id: string,
  head: Record<string, unknown>,
  workflowLevels: ProposalWorkflowLevel[],
): ProposalFormAiRowDto {
  return {
    proposalSubmissionId: id,
    proposalCode: str(head, 'proposalCode'),
    proposalStatus: str(head, 'proposalStatus'),
    proposalSubmissionDate: day(head, 'proposalSubmissionDate'),
    withdrawDate: day(head, 'withdrawDate'),
    declinedDate: day(head, 'declinedDate'),
    withdrawReason: str(head, 'withdrawReason'),
    proposalAmount: num(head, 'proposalAmount'),
    currency: str(head, 'currency'),
    showPricingCriteria: bool(head, 'showPricingCriteria'),
    vendorRepresentativeName: str(head, 'vendorRepresentativeName'),
    vendorRepresentativeEmail: str(head, 'vendorRepresentativeEmail'),
    vendorName: str(head, 'vendorName'),
    vendorCode: str(head, 'vendorCode'),
    rfpNumber: str(head, 'rfpNumber'),
    rfpName: str(head, 'rfpName'),
    invitationStatus: str(head, 'invitationStatus'),
    invitationAt: str(head, 'invitationAt'),
    viewedAt: str(head, 'viewedAt'),
    respondedAt: str(head, 'respondedAt'),
    declinedAt: str(head, 'declinedAt'),
    declineReason: str(head, 'declineReason'),
    clarificationEndDate: day(head, 'clarificationEndDate'),
    vendorInvitationSent: str(head, 'vendorInvitationSent'),
    proposalEvaluationStarted: str(head, 'proposalEvaluationStarted'),
    pricingCriteria: json(head, 'pricingCriteria'),
    evaluationStatus: str(head, 'evaluationStatus'),
    recommendation: str(head, 'recommendation'),
    evaluationSubmittedDate: str(head, 'evaluationSubmittedDate'),
    evaluationCompletedAt: str(head, 'evaluationCompletedAt'),
    evaluationStartDate: day(head, 'evaluationStartDate'),
    levelCompletedDate: str(head, 'levelCompletedDate'),
    proposalEvaluationApproverName: str(head, 'proposalEvaluationApproverName'),
    proposalEvaluationApproverEmail: str(head, 'proposalEvaluationApproverEmail'),
    evaluatorDepartmentName: str(head, 'evaluatorDepartmentName'),
    evaluatorDepartmentCode: str(head, 'evaluatorDepartmentCode'),
    approvalStatus: str(head, 'approvalStatus'),
    isProposalEvaluation: bool(head, 'isProposalEvaluation'),
    roleName: str(head, 'roleName'),
    levelOrder: num(head, 'levelOrder'),
    isFinalApprover: bool(head, 'isFinalApprover'),
    hasDelegation: bool(head, 'hasDelegation'),
    isDelegated: bool(head, 'isDelegated'),
    delegateUserName: str(head, 'delegateUserName'),
    delegateUserEmail: str(head, 'delegateUserEmail'),
    isCurrentApprover: bool(head, 'isCurrentApprover'),
    evaluationScores: json(head, 'evaluationScores'),
    score: num(head, 'score'),
    evaluationApprovalCount: num(head, 'evaluationApprovalCount'),
    isAwarded: bool(head, 'isAwarded'),
    awardedDate: str(head, 'awardedDate'),
    contractCode: str(head, 'contractCode'),
    proposalCodeEndsWith: str(head, 'proposalCodeEndsWith'),
    proposalDocumentCount: num(head, 'proposalDocumentCount'),
    hasProposalDocuments: bool(head, 'hasProposalDocuments'),
    clarificationCount: num(head, 'clarificationCount'),
    openClarificationCount: num(head, 'openClarificationCount'),
    answeredClarificationCount: num(head, 'answeredClarificationCount'),
    clarifications: json(head, 'clarifications'),
    workflowLevels,
  };
}

export function packageProposalRows(
  rows: Record<string, unknown>[],
  filters: Record<string, ProposalFormAiFilterValue> = {},
): {
  totalSubmissions: number;
  items: ProposalFormAiRowDto[];
} {
  const totalSubmissions = Number(rows[0]?.totalRowCount ?? 0);
  const highlight = LEVEL_FILTER_KEYS.some((key) => filters[key] != null);
  const order: string[] = [];
  const groups = new Map<string, Record<string, unknown>[]>();
  for (const row of rows) {
    const id = str(row, 'proposalSubmissionId');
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
    const workflowLevels = group.map((row) => toLevel(row, filters, highlight));
    return toItem(id, head, workflowLevels);
  });

  return {
    totalSubmissions: Number.isFinite(totalSubmissions)
      ? totalSubmissions
      : items.length,
    items,
  };
}
