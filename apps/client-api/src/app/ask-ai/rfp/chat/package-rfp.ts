import type { RfpAskAiItem, RfpWorkflowLevel } from '../data/package-rfp-list.js';
import { listVisual, statVisual, type AskAiVisual } from '../../visual.js';

function levelSentence(level: RfpWorkflowLevel): string {
  const role = level.roleName?.trim() || 'This level';
  const status = level.workflowLevelStatus ?? 'unknown';
  const who = level.workflowApproverName?.trim();
  return `${level.setupLevelOrder ?? '?'}. ${role} is ${status}${who ? ` (${who})` : ''}`;
}

function labelStatus(raw: string | null | undefined): string {
  if (!raw) return '';
  return raw.trim().replace(/(^|[\s-])([a-z])/g, (_, lead: string, ch: string) => lead + ch.toUpperCase());
}

function bullet(label: string, value: string | null | undefined): string | null {
  const text = value?.trim();
  if (!text || text === '0') return null;
  return `• ${label}: ${text}`;
}

export const RFP_DETAIL_FACTS = [
  'status',
  'category',
  'type',
  'priority',
  'requestor',
  'department',
  'budget',
  'deadline',
  'submissionStart',
  'documents',
  'proposals',
] as const;

export type RfpDetailFact = (typeof RFP_DETAIL_FACTS)[number];

function money(item: RfpAskAiItem): string | null {
  if (item.budgetValue == null || item.budgetValue === 0) return null;
  const amount = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(item.budgetValue);
  const currency = item.budgetCurrency?.trim();
  return currency ? `${currency} ${amount}` : amount;
}

function currentLevel(item: RfpAskAiItem): RfpWorkflowLevel | undefined {
  return (
    item.workflowLevels.find((level) => level.isCurrentApprover) ??
    item.workflowLevels.find((level) => level.workflowLevelStatus === 'pending')
  );
}

function workflowValue(item: RfpAskAiItem): string | null {
  const level =
    currentLevel(item) ??
    [...item.workflowLevels]
      .filter((row) => row.workflowLevelStatus)
      .sort((a, b) => (b.setupLevelOrder ?? 0) - (a.setupLevelOrder ?? 0))[0];
  if (!level?.workflowLevelStatus) return null;
  const status = labelStatus(level.workflowLevelStatus);
  const role = level.roleName?.trim();
  if (!status) return null;
  return role ? `${status} at ${role}` : status;
}

function submissionDates(item: RfpAskAiItem): string | null {
  const start = item.submissionStartDate?.slice(0, 10);
  const end = item.submissionDeadline?.slice(0, 10);
  if (start && end) return `${start} to ${end}`;
  return start || end || null;
}

function factBullet(item: RfpAskAiItem, fact: RfpDetailFact): string | null {
  switch (fact) {
    case 'status':
      return bullet('Status', labelStatus(item.rfpStatus));
    case 'category':
      return bullet('Category', item.rfpCategory);
    case 'type':
      return bullet('Type', item.rfpType);
    case 'priority':
      return bullet('Priority', item.priority);
    case 'requestor':
      return bullet('Requestor', item.requestorName?.trim() || item.requestorEmail);
    case 'department':
      return bullet('Department', item.RfpDepartmentName);
    case 'budget':
      return bullet('Budget', money(item));
    case 'deadline':
      return bullet('Deadline', item.submissionDeadline?.slice(0, 10));
    case 'submissionStart':
      return bullet('Submission start', item.submissionStartDate?.slice(0, 10));
    case 'documents':
      return item.documentCount ? bullet('Document count', String(item.documentCount)) : null;
    case 'proposals':
      return item.proposalCount ? bullet('Proposals', String(item.proposalCount)) : null;
  }
}

function detailCard(item: RfpAskAiItem): string {
  const details = [
    factBullet(item, 'status'),
    bullet('Reference', item.rfpNumber),
    factBullet(item, 'department'),
    factBullet(item, 'category'),
    factBullet(item, 'type'),
    factBullet(item, 'priority'),
    factBullet(item, 'budget'),
    bullet('Submission dates', submissionDates(item)),
  ].filter((line): line is string => Boolean(line));
  const request = [
    factBullet(item, 'requestor'),
    bullet('Created', item.createdAt?.slice(0, 10)),
    factBullet(item, 'proposals'),
    bullet('Current workflow', workflowValue(item)),
  ].filter((line): line is string => Boolean(line));
  const documents = factBullet(item, 'documents');
  const blocks = [rfpName(item)];
  if (details.length) blocks.push('', 'RFP details', ...details);
  if (request.length) blocks.push('', 'Request and workflow', ...request);
  if (documents) blocks.push('', 'Documents', documents);
  return blocks.join('\n');
}

function rfpName(item: RfpAskAiItem): string {
  const code = item.rfpNumber?.trim();
  const title = item.title?.trim();
  const label = title || code || 'This RFP';
  return code && code !== label ? `${label} (${code})` : label;
}

function rfpLine(item: RfpAskAiItem, index: number): string {
  const status = labelStatus(item.rfpStatus);
  const department = item.RfpDepartmentName?.trim() ?? '';
  const value = money(item);
  const deadline = item.submissionDeadline?.slice(0, 10) ?? '';
  let line = `${index + 1}. ${rfpName(item)}`;
  if (status) line += ` is ${status}`;
  if (department) line += ` under ${department}`;
  if (value) line += ` with a value of ${value}`;
  if (deadline) line += status || department || value ? ` and the deadline is ${deadline}` : ` deadline is ${deadline}`;
  return `${line}.`;
}

export function formatRfpListProse(total: number, items: RfpAskAiItem[]): string {
  const noun = total === 1 ? 'RFP' : 'RFPs';
  if (!items.length) return `Total ${total} ${noun}. No matching RFPs.`;
  const lines = items.map(rfpLine);
  const more = total > items.length ? `\nShowing ${items.length} of ${total}.` : '';
  return `Total ${total} ${noun}.\n${lines.join('\n')}${more}`;
}

function workflowCard(item: RfpAskAiItem): string {
  const status = labelStatus(item.rfpStatus);
  const head = `${rfpName(item)}${status ? ` is ${status}` : ''}.`;
  const ladder = item.workflowLevels.map(levelSentence).join('\n');
  return ladder ? `${head}\n${ladder}` : head;
}

export function formatRfpDetailProse(
  item: RfpAskAiItem | undefined,
  focus: 'summary' | 'workflow' | 'auto',
  asked?: RfpDetailFact[],
): string {
  if (!item) return 'No matching RFP.';
  if (focus === 'workflow') return workflowCard(item);
  if (asked?.length) {
    const lines = asked.map((fact) => factBullet(item, fact)).filter((line): line is string => Boolean(line));
    return lines.length ? `${rfpName(item)}\n${lines.join('\n')}` : `${rfpName(item)}\nNot set`;
  }
  return detailCard(item);
}

export function rfpListVisual(message: string, total: number, items: RfpAskAiItem[]): AskAiVisual | null {
  return listVisual(
    message,
    total,
    total === 1 ? 'RFP' : 'RFPs',
    items.map((item) => ({
      label: rfpName(item),
      amount: item.budgetValue,
      status: item.rfpStatus,
      date: item.submissionDeadline?.slice(0, 10) ?? null,
      daysLeft: null,
    })),
  );
}

export function rfpDetailVisual(
  item: RfpAskAiItem | undefined,
  focus: 'summary' | 'workflow' | 'auto',
  asked?: RfpDetailFact[],
): AskAiVisual | null {
  if (!item || focus === 'workflow') return null;
  if (asked?.length === 1) {
    const fact = asked[0];
    if (fact === 'documents') return null;
    if (fact === 'budget') {
      const note = money(item);
      return note ? statVisual('Budget', note) : null;
    }
    if (fact === 'proposals' && item.proposalCount != null) return statVisual('Proposals', item.proposalCount);
    if (fact === 'deadline' || fact === 'submissionStart') {
      const date = (fact === 'deadline' ? item.submissionDeadline : item.submissionStartDate)?.slice(0, 10);
      return date ? statVisual(fact === 'deadline' ? 'Deadline' : 'Submission start', date) : null;
    }
    return null;
  }
  return null;
}
