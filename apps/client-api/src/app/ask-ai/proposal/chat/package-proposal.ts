/**
 * Compact proposal rows for Ask AI tools — section focus + omit null/false noise.
 */

import { listVisual, statVisual, type AskAiVisual } from '../../visual.js';
import type { ProposalFormAiRowDto } from '../data/dto/list-proposals-ask-ai.response.dto.js';
import type { ListProposalsAskAiRequestDto } from '../data/dto/list-proposals-ask-ai.request.dto.js';
import {
  INVITATION_STATUS_SECTION_ORDER,
  PROPOSAL_COMPLETED_SECTION_ORDER,
  visibleApprovalStatus,
  visibleEvaluationStatus,
  visibleInvitationStatus,
  visibleProposalStatus,
  type ProposalStatusBreakdown,
} from './proposal-ask-ai-status.js';

export type ProposalDetailFocus =
  | 'summary'
  | 'workflow'
  | 'clarifications'
  | 'scores'
  | 'documents'
  | 'auto';

/** Presence flags: omit when false unless the ask is about the negative. */
const PRESENCE_FLAGS = new Set([
  'isCurrentApprover',
  'isFinalApprover',
  'isAwarded',
  'hasDelegation',
  'isDelegated',
  'hasProposalDocuments',
  'showPricingCriteria',
]);

/** Count fields: omit when 0 in prose (still kept in payload when > 0). */
const ZERO_OMIT_COUNTS = new Set([
  'proposalDocumentCount',
  'clarificationCount',
  'openClarificationCount',
  'answeredClarificationCount',
]);

const SUMMARY_KEYS = [
  'proposalSubmissionId',
  'proposalCode',
  'proposalStatus',
  'vendorName',
  'vendorCode',
  'vendorRepresentativeName',
  'rfpNumber',
  'rfpName',
  'proposalAmount',
  'currency',
  'score',
  'invitationStatus',
  'evaluationStatus',
  'approvalStatus',
  'vendorInvitationSent',
  'proposalEvaluationStarted',
  'clarificationEndDate',
  'isAwarded',
  'awardedDate',
  'contractCode',
  'proposalDocumentCount',
  'hasProposalDocuments',
  'clarificationCount',
  'openClarificationCount',
  'answeredClarificationCount',
  'workflowLevels',
] as const;

/** Included on list rows only when the tool call used role-related filters. */
const ROLE_LIST_KEYS = [
  'roleName',
  'levelOrder',
  'isFinalApprover',
  'isCurrentApprover',
] as const;

const WORKFLOW_KEYS = [
  ...SUMMARY_KEYS,
  ...ROLE_LIST_KEYS,
  'proposalEvaluationApproverName',
  'proposalEvaluationApproverEmail',
  'delegateUserName',
  'delegateUserEmail',
  'hasDelegation',
  'isDelegated',
  'evaluatorDepartmentName',
  'evaluatorDepartmentCode',
] as const;

export type ProposalListRoleFocus = {
  /** True when query used isFinalApprover / isCurrentApprover / roleName. */
  includeRoleFields: boolean;
};

/** Filter-driven (not question keywords): expose role fields only when those filters were set. */
export function proposalListRoleFocus(
  query: Pick<
    ListProposalsAskAiRequestDto,
    'isFinalApprover' | 'isCurrentApprover' | 'roleName'
  >,
): ProposalListRoleFocus {
  const set = (v: string | undefined) =>
    v != null && String(v).trim() !== '';
  return {
    includeRoleFields:
      set(query.isFinalApprover) ||
      set(query.isCurrentApprover) ||
      set(query.roleName),
  };
}

const CLARIFICATION_KEYS = [...SUMMARY_KEYS, 'clarifications'] as const;

const SCORES_KEYS = [
  ...SUMMARY_KEYS,
  'score',
  'evaluationScores',
  'pricingCriteria',
  'recommendation',
  'evaluationApprovalCount',
] as const;

const DOCUMENTS_KEYS = [...SUMMARY_KEYS] as const;

function keysForFocus(focus: ProposalDetailFocus): readonly string[] {
  switch (focus) {
    case 'workflow':
      return WORKFLOW_KEYS;
    case 'clarifications':
      return CLARIFICATION_KEYS;
    case 'scores':
      return SCORES_KEYS;
    case 'documents':
      return DOCUMENTS_KEYS;
    case 'summary':
    case 'auto':
    default:
      return SUMMARY_KEYS;
  }
}

/** Apply Ask AI status allowlist so the model never sees other status enums. */
export function applyAskAiStatusVisibility(
  row: Record<string, unknown>,
): Record<string, unknown> {
  return {
    ...row,
    proposalStatus: visibleProposalStatus(
      row.proposalStatus as string | null | undefined,
    ),
    invitationStatus: visibleInvitationStatus(
      row.invitationStatus as string | null | undefined,
    ),
    evaluationStatus: visibleEvaluationStatus(
      row.evaluationStatus as string | null | undefined,
    ),
    approvalStatus: visibleApprovalStatus(
      row.approvalStatus as string | null | undefined,
    ),
  };
}

/** Drop null/empty; drop false presence flags (keep true); drop zero counts. */
export function compactProposalFields(
  row: Record<string, unknown>,
  keys: readonly string[],
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of keys) {
    const value = row[key];
    if (value == null) continue;
    if (typeof value === 'string' && !value.trim()) continue;
    if (PRESENCE_FLAGS.has(key) && value === false) continue;
    if (ZERO_OMIT_COUNTS.has(key) && value === 0) continue;
    out[key] = value;
  }
  return out;
}

export function packageProposalSummaryRow(
  row: ProposalFormAiRowDto,
  roleFocus: ProposalListRoleFocus = { includeRoleFields: false },
): Record<string, unknown> {
  const keys = roleFocus.includeRoleFields
    ? [...SUMMARY_KEYS, ...ROLE_LIST_KEYS]
    : SUMMARY_KEYS;
  const visible = applyAskAiStatusVisibility(
    row as unknown as Record<string, unknown>,
  );
  return compactProposalFields(visible, keys);
}

export function packageProposalDetail(
  row: ProposalFormAiRowDto,
  focus: ProposalDetailFocus = 'auto',
): Record<string, unknown> {
  const resolved = focus === 'auto' ? 'summary' : focus;
  const visible = applyAskAiStatusVisibility(
    row as unknown as Record<string, unknown>,
  );
  // Workflow ask: ladder is authoritative — strip single-level snapshot noise.
  if (resolved === 'workflow') {
    const packed = compactProposalFields(visible, keysForFocus(resolved));
    if (Array.isArray(packed.workflowLevels) && packed.workflowLevels.length) {
      delete packed.roleName;
      delete packed.levelOrder;
      delete packed.approvalStatus;
      delete packed.evaluationStatus;
    }
    return packed;
  }
  return compactProposalFields(visible, keysForFocus(resolved));
}

export function formatProposalCountProse(total: number): string {
  const noun = total === 1 ? 'proposal' : 'proposals';
  if (total === 0) return 'Total 0 proposals. No matching proposals.';
  return `Total ${total} ${noun}.`;
}

function statusSectionOrder(
  breakdown: ProposalStatusBreakdown,
): readonly string[] {
  return breakdown === 'invitationStatus'
    ? INVITATION_STATUS_SECTION_ORDER
    : PROPOSAL_COMPLETED_SECTION_ORDER;
}

function statusOf(
  item: Record<string, unknown>,
  breakdown: ProposalStatusBreakdown,
): string {
  const raw =
    breakdown === 'invitationStatus'
      ? item.invitationStatus
      : item.proposalStatus;
  const visible =
    breakdown === 'invitationStatus'
      ? visibleInvitationStatus(raw as string | null | undefined)
      : visibleProposalStatus(raw as string | null | undefined);
  return visible ?? 'other';
}

/** Group items into status sections (count + list lines). */
export function formatProposalStatusSections(
  items: Array<Record<string, unknown>>,
  breakdown: ProposalStatusBreakdown,
): string[] {
  const order = statusSectionOrder(breakdown);
  const buckets = new Map<string, Array<Record<string, unknown>>>();
  for (const key of order) buckets.set(key, []);
  buckets.set('other', []);
  for (const item of items) {
    const key = statusOf(item, breakdown);
    const list = buckets.get(key) ?? buckets.get('other')!;
    list.push(item);
  }
  const lines: string[] = [];
  let n = 1;
  const emit = (label: string, rows: Array<Record<string, unknown>>) => {
    if (!rows.length) return;
    if (lines.length) lines.push(''); // blank line between status sections
    lines.push(`${label} (${rows.length}):`);
    for (const item of rows) {
      lines.push(formatProposalListLine(item, n));
      n += 1;
    }
  };
  for (const key of order) {
    emit(key, buckets.get(key) ?? []);
  }
  emit('other', buckets.get('other') ?? []);
  return lines;
}

function labelWords(raw: string): string {
  return raw.replace(/(^|[\s-])([a-z])/g, (_, lead: string, ch: string) => lead + ch.toUpperCase());
}

function moneyText(amount: number, currency: unknown): string | null {
  if (!Number.isFinite(amount) || amount === 0) return null;
  const formatted = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(amount);
  const code = typeof currency === 'string' ? currency.trim() : '';
  return code ? `${code} ${formatted}` : formatted;
}

function shown(value: unknown): string | null {
  if (value == null) return null;
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value === 0) return null;
    return String(value);
  }
  const text = String(value).trim();
  if (!text || text === '0') return null;
  return text;
}

function detailBullet(label: string, value: unknown): string | null {
  const text = shown(value);
  return text ? `• ${label}: ${text}` : null;
}

function namedVendor(item: Record<string, unknown>): string | null {
  const name = shown(item.vendorName) ?? shown(item.vendorCode);
  if (!name || name.toLowerCase() === 'unknown vendor') return null;
  return name;
}

function rfpLabel(item: Record<string, unknown>): string | null {
  const name = shown(item.rfpName);
  const code = shown(item.rfpNumber);
  if (name && code && name !== code) return `${name} (${code})`;
  return name ?? code;
}

function proposalWorkflowValue(packed: Record<string, unknown>): string | null {
  const levels = Array.isArray(packed.workflowLevels) ? packed.workflowLevels : [];
  const rows = levels.filter((row): row is Record<string, unknown> => Boolean(row) && typeof row === 'object');
  const current =
    rows.find((row) => row.isCurrentApprover === true) ??
    rows.find((row) => String(row.approvalStatus ?? '').trim().toLowerCase() === 'pending') ??
    [...rows].reverse().find((row) => shown(row.approvalStatus));
  const statusRaw = current ? shown(current.approvalStatus) : shown(packed.approvalStatus);
  const role = current ? shown(current.roleName) : shown(packed.roleName);
  const status = statusRaw ? labelWords(statusRaw) : null;
  if (status && role) return `${status} at ${role}`;
  return status;
}

function formatProposalListLine(item: Record<string, unknown>, index: number): string {
  const code = String(item.proposalCode ?? item.proposalSubmissionId ?? 'Proposal');
  const status = shown(item.proposalStatus);
  const vendor = namedVendor(item);
  const value = moneyText(proposalAmount(item) ?? 0, item.currency);
  const rfp = rfpLabel(item);
  let line = `${index}. ${code}`;
  if (status) line += ` is ${labelWords(status)}`;
  if (vendor) line += ` under ${vendor}`;
  if (value) line += ` with a value of ${value}`;
  line += '.';
  if (rfp) line += ` RFP is ${rfp}.`;
  return line;
}

/** Names only — "which vendors were invited" is not a proposal card. */
export function formatProposalVendorNames(
  items: Array<Record<string, unknown>>,
): string {
  const names: string[] = [];
  const seen = new Set<string>();
  for (const item of items) {
    const name = vendorLabel(item);
    const key = name.trim().toLowerCase();
    if (!key || key === 'unknown vendor' || seen.has(key)) continue;
    seen.add(key);
    names.push(name.trim());
  }
  if (!names.length) return 'No vendors.';
  const noun = names.length === 1 ? 'vendor' : 'vendors';
  return `${names.length} ${noun}.\n${names.map((name, index) => `${index + 1}. ${name}`).join('\n')}`;
}

function vendorLabel(item: Record<string, unknown>): string {
  if (item.vendorName) return String(item.vendorName);
  if (item.vendorCode) return String(item.vendorCode);
  return 'unknown vendor';
}

function distinctRoleNames(
  items: Array<Record<string, unknown>>,
  predicate: (item: Record<string, unknown>) => boolean,
): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of items) {
    if (!predicate(item)) continue;
    const role = String(item.roleName ?? '').trim();
    if (!role || seen.has(role.toLowerCase())) continue;
    seen.add(role.toLowerCase());
    out.push(role);
  }
  return out;
}

export function formatProposalListProse(
  total: number,
  items: Array<Record<string, unknown>>,
  roleFocus: ProposalListRoleFocus = { includeRoleFields: false },
  statusBreakdown: ProposalStatusBreakdown | null = null,
): string {
  const heading = formatProposalCountProse(total);
  if (!items.length) return heading;
  const lines: string[] = [heading];
  // Role summary lines only when filters asked for roles — no per-line role suffix.
  if (roleFocus.includeRoleFields) {
    const finalRoles = distinctRoleNames(
      items,
      (i) => i.isFinalApprover === true,
    );
    if (finalRoles.length) {
      lines.push(
        finalRoles.length === 1
          ? `Final approver role: ${finalRoles[0]}`
          : `Final approver roles: ${finalRoles.join(', ')}`,
      );
    }
    const currentRoles = distinctRoleNames(
      items,
      (i) => i.isCurrentApprover === true && i.isFinalApprover !== true,
    );
    if (currentRoles.length) {
      lines.push(
        currentRoles.length === 1
          ? `Current approver role: ${currentRoles[0]}`
          : `Current approver roles: ${currentRoles.join(', ')}`,
      );
    }
    if (!finalRoles.length && !currentRoles.length) {
      const roles = distinctRoleNames(items, (i) => Boolean(i.roleName));
      if (roles.length) {
        lines.push(
          roles.length === 1 ? `Role: ${roles[0]}` : `Roles: ${roles.join(', ')}`,
        );
      }
    }
  }
  if (statusBreakdown) {
    lines.push(...formatProposalStatusSections(items, statusBreakdown));
  } else {
    items.forEach((item, index) => {
      lines.push(formatProposalListLine(item, index + 1));
    });
  }
  if (total > items.length) {
    lines.push(`Showing ${items.length} of ${total}.`);
  }
  return lines.join('\n');
}

type WorkflowLevel = {
  levelOrder?: number | null;
  roleName?: string | null;
  approvalStatus?: string | null;
};

function formatWorkflowLadder(levels: unknown): string[] {
  if (!Array.isArray(levels) || !levels.length) return [];
  const sorted = [...levels].sort((a, b) => {
    const ao = Number((a as WorkflowLevel)?.levelOrder ?? 0);
    const bo = Number((b as WorkflowLevel)?.levelOrder ?? 0);
    return ao - bo;
  });
  const lines: string[] = ['Workflow:'];
  let i = 1;
  for (const raw of sorted) {
    const lvl = raw as WorkflowLevel;
    const role = (lvl.roleName ?? 'Unknown role').toString().trim() || 'Unknown role';
    const status =
      visibleApprovalStatus(lvl.approvalStatus) ??
      ((lvl.approvalStatus ?? 'unknown').toString().trim() || 'unknown');
    lines.push(`${i}. ${role} is ${status}`);
    i += 1;
  }
  return lines;
}

export function formatProposalDetailProse(
  packed: Record<string, unknown>,
  focus: ProposalDetailFocus,
): string {
  const code = packed.proposalCode ?? packed.proposalSubmissionId ?? 'Proposal';
  const awarded = shown(packed.awardedDate)?.slice(0, 10);
  const bullets = [
    detailBullet('Vendor', namedVendor(packed)),
    detailBullet('Vendor code', packed.vendorCode),
    detailBullet('Vendor representative', packed.vendorRepresentativeName),
    detailBullet('RFP', rfpLabel(packed)),
    detailBullet('Amount', moneyText(proposalAmount(packed) ?? 0, packed.currency)),
    detailBullet('Status', shown(packed.proposalStatus) ? labelWords(String(packed.proposalStatus)) : null),
    detailBullet('Current workflow', proposalWorkflowValue(packed)),
    detailBullet('Score', packed.score),
    awarded ? detailBullet('Awarded', awarded) : null,
    detailBullet('Contract', packed.contractCode),
  ].filter((line): line is string => Boolean(line));
  const lines = bullets.length ? [String(code), '', 'Proposal details', ...bullets] : [String(code)];

  const resolved = focus === 'auto' ? 'summary' : focus;
  if (resolved === 'documents' || resolved === 'clarifications') {
    const extra = [
      detailBullet('Proposal documents', packed.proposalDocumentCount),
      detailBullet('Proposal clarifications', packed.clarificationCount),
      detailBullet('Open proposal clarifications', packed.openClarificationCount),
    ].filter((line): line is string => Boolean(line));
    lines.push(...extra);
  }
  if (resolved === 'scores') {
    const recommendation = detailBullet('Recommendation', packed.recommendation);
    if (recommendation) lines.push(recommendation);
  }
  if (resolved === 'workflow') {
    const ladder = formatWorkflowLadder(packed.workflowLevels);
    if (ladder.length) {
      lines.push('');
      lines.push(...ladder);
    }
  }
  if (resolved === 'clarifications' && packed.clarifications != null) {
    lines.push('Proposal clarifications are included in the tool payload.');
  }
  return lines.join('\n');
}

function proposalAmount(item: Record<string, unknown>): number | null {
  const value = item.proposalAmount;
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() && Number.isFinite(Number(value))) return Number(value);
  return null;
}

function proposalDate(item: Record<string, unknown>): string | null {
  const raw = item.clarificationEndDate ?? item.awardedDate;
  return typeof raw === 'string' && raw.length >= 10 ? raw.slice(0, 10) : null;
}

export function proposalListVisual(
  message: string,
  total: number,
  items: Array<Record<string, unknown>>,
): AskAiVisual | null {
  return listVisual(
    message,
    total,
    total === 1 ? 'proposal' : 'proposals',
    items.map((item) => ({
      label: String(item.proposalCode ?? item.proposalSubmissionId ?? 'Proposal'),
      amount: proposalAmount(item),
      status: item.proposalStatus ? String(item.proposalStatus) : null,
      date: proposalDate(item),
      daysLeft: null,
    })),
  );
}

export function proposalNamesVisual(_items: Array<Record<string, unknown>>): AskAiVisual | null {
  return null;
}

export function proposalDetailVisual(
  packed: Record<string, unknown>,
  focus: ProposalDetailFocus,
): AskAiVisual | null {
  const resolved = focus === 'auto' ? 'summary' : focus;
  if (resolved === 'workflow' || resolved === 'documents' || resolved === 'clarifications') return null;
  if (resolved === 'scores') {
    const score = packed.score;
    return typeof score === 'number' && score !== 0 ? statVisual('Score', score) : null;
  }
  return null;
}
