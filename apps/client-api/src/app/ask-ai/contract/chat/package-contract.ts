import type { ContractAskAiItem, ContractWorkflowLevel } from '../data/package-contract-list.js';
import { askedAskAiPageSize } from '../../asked-page-size.js';
import { listVisual, statVisual, type AskAiVisual } from '../../visual.js';

export const CONTRACT_DETAIL_FACTS = [
  'status',
  'reference',
  'vendor',
  'department',
  'budget',
  'contractDates',
  'contractStart',
  'contractEnd',
  'requestor',
  'created',
  'workflow',
  'repository',
  'renewal',
  'msa',
  'documents',
  'parent',
] as const;

export type ContractDetailFact = (typeof CONTRACT_DETAIL_FACTS)[number];

function day(value: string | null | undefined): string | null {
  return value ? value.slice(0, 10) : null;
}

function titleOf(item: ContractAskAiItem): string {
  return item.title?.trim() || item.contractName?.trim() || item.formSubmissionsCode?.trim() || 'This contract';
}

/** Repository code when the contract is in the repository, otherwise the form code. */
function titleWithCode(item: ContractAskAiItem): string {
  const title = titleOf(item);
  const code = item.contractCode?.trim() || item.formSubmissionsCode?.trim();
  return code && code !== title ? `${title} (${code})` : title;
}

function referenceOf(item: ContractAskAiItem): string | null {
  return item.contractCode?.trim() || item.formSubmissionsCode?.trim() || null;
}

function labelStatus(raw: string | null | undefined): string {
  if (!raw) return 'Not set';
  return raw.replace(/(^|[\s-])([a-z])/g, (_, lead: string, ch: string) => lead + ch.toUpperCase());
}

function money(item: ContractAskAiItem): string | null {
  if (item.budgetValue == null || item.budgetValue === 0) return null;
  const amount = new Intl.NumberFormat('en-US', {
    maximumFractionDigits: 2,
  }).format(item.budgetValue);
  const currency = item.budgetCurrency?.trim();
  return currency ? `${currency} ${amount}` : amount;
}

function endLine(end: string | null, today: string): string | null {
  const date = day(end);
  if (!date) return null;
  return date < today ? `Expired on: ${date}` : `Expires on: ${date}`;
}

function currentLevel(item: ContractAskAiItem): ContractWorkflowLevel | undefined {
  return (
    item.workflowLevels.find((level) => level.isCurrentApprover) ??
    item.workflowLevels.find((level) => level.workflowStatus === 'pending')
  );
}

function workflowValue(item: ContractAskAiItem): string | null {
  const level = currentLevel(item);
  if (level?.workflowStatus) {
    const status = labelStatus(level.workflowStatus);
    const role = level.roleName?.trim();
    return role ? `${status} at ${role}` : status;
  }
  const finished = [...item.workflowLevels]
    .filter((row) => row.workflowStatus)
    .sort((a, b) => (b.levelOrder ?? 0) - (a.levelOrder ?? 0))[0];
  const status = item.formSubmissionStatus
    ? labelStatus(item.formSubmissionStatus)
    : finished?.workflowStatus
      ? labelStatus(finished.workflowStatus)
      : null;
  if (!status) return null;
  const role = finished?.roleName?.trim();
  return role ? `${status} at ${role}` : status;
}

function bullet(label: string, value: string | null | undefined): string | null {
  const text = value?.trim();
  if (!text) return null;
  return `• ${label}: ${text}`;
}

function factBullet(item: ContractAskAiItem, fact: ContractDetailFact, today: string): string | null {
  switch (fact) {
    case 'status':
      return bullet('Status', item.formSubmissionStatus ? labelStatus(item.formSubmissionStatus) : null);
    case 'reference':
      return bullet('Reference', referenceOf(item));
    case 'vendor':
      return bullet('Vendor', item.vendorName?.trim() || item.vendorCode?.trim());
    case 'department':
      return bullet('Department', item.FormSubmissionDepartmentName?.trim());
    case 'budget':
      return bullet('Budget', money(item));
    case 'contractDates': {
      const start = day(item.contractStartDate);
      const end = day(item.contractEndDate);
      if (start && end) return bullet('Contract dates', `${start} to ${end}`);
      if (start) return bullet('Contract dates', start);
      if (end) return bullet('Contract dates', end);
      return null;
    }
    case 'contractStart':
      return bullet('Start date', day(item.contractStartDate));
    case 'contractEnd': {
      const line = endLine(item.contractEndDate, today);
      return line ? `• ${line}` : null;
    }
    case 'requestor':
      return bullet('Requestor', item.requestorName?.trim() || item.requestorEmail?.trim());
    case 'created':
      return bullet('Created', day(item.createdAt));
    case 'workflow':
      return bullet('Current workflow', workflowValue(item));
    case 'repository':
      return bullet(
        'Repository status',
        item.contractRepositoryStatus ? labelStatus(item.contractRepositoryStatus) : null,
      );
    case 'renewal': {
      if (item.canRenew == null && item.renewalDaysLeft == null) return null;
      const open = item.canRenew == null ? null : item.canRenew ? 'Open' : 'Closed';
      const days =
        item.renewalDaysLeft == null || item.renewalDaysLeft === 0
          ? null
          : `${item.renewalDaysLeft} days left`;
      return bullet('Renewal', [open, days].filter(Boolean).join(', '));
    }
    case 'msa':
      return bullet('MSA', item.msaType?.trim() || (item.msa ? 'Available' : null));
    case 'documents': {
      if (item.aiDocuments.length) {
        const lines = item.aiDocuments.map((doc) => {
          const name = doc.filename?.trim() || 'Document';
          const summary = doc.summary?.trim();
          return summary ? `• ${name}: ${summary}` : `• ${name}`;
        });
        return lines.join('\n');
      }
      if (!item.supportingDocumentCount) return null;
      return bullet('Supporting documents', String(item.supportingDocumentCount));
    }
    case 'parent':
      return item.hasParentContract
        ? bullet('Parent contract', item.parentContractName?.trim() || item.parentContractCode?.trim())
        : null;
  }
}

/** Repository status when the contract is in the repository, otherwise the form status. */
function listStatus(item: ContractAskAiItem): string | null {
  const raw = item.inContractRepository
    ? item.contractRepositoryStatus || item.formSubmissionStatus
    : item.formSubmissionStatus || item.contractRepositoryStatus;
  return raw ? labelStatus(raw) : null;
}

function listBlock(item: ContractAskAiItem, index: number, today: string): string {
  const vendor = item.vendorName?.trim() || item.vendorCode?.trim() || '';
  const value = money(item);
  const status = listStatus(item);
  const date = day(item.contractEndDate);
  let line = `${index + 1}. ${titleWithCode(item)}`;
  if (status) line += ` is ${status}`;
  if (vendor) line += ` under ${vendor}`;
  if (value) line += ` with a value of ${value}`;
  if (date) {
    const ending = date < today ? `expired on ${date}` : `expires on ${date}`;
    line += status || vendor || value ? ` and ${ending}` : ` ${ending}`;
  }
  return `${line}.`;
}

const REPOSITORY_TABS = 'contractRepositoryMy,contractRepositoryTeam';
const LIFECYCLE_TABS = 'myRequest,teamRequest,pendingApproval,approvedRequest,esignInitiated';

/**
 * The word repository means both repository tabs, even in "my repository".
 * Lifecycle with no single list named means all five lifecycle tabs.
 * Returns null when the model's own tabTypes should stand.
 */
export function tabsForContractQuestion(message: string): string | null {
  const text = message.toLowerCase();
  if (/\brepositor(?:y|ies)\b/.test(text)) return REPOSITORY_TABS;
  const oneList =
    /\bmy requests?\b/.test(text) ||
    /\bteam requests?\b/.test(text) ||
    /\bwaiting for my approval\b/.test(text) ||
    /\be-?sign (?:list|initiated)\b/.test(text) ||
    /\bapproved requests?\b/.test(text);
  if (/\blifecycle\b/.test(text) && !oneList) return LIFECYCLE_TABS;
  return null;
}

/** title already covers the repository name, the form name, and the template title. */
export function useContractTitle(query: Record<string, string>): void {
  if (!query.contractName) return;
  if (!query.title) query.title = query.contractName;
  delete query.contractName;
}

/** 10 unless the question names a count, such as "top 5" or "20 contracts". */
export function askedContractPageSize(message: string, max = 100): number {
  return askedAskAiPageSize(message, max);
}

function detailCard(item: ContractAskAiItem, today: string): string {
  const details = [
    factBullet(item, 'status', today),
    factBullet(item, 'reference', today),
    factBullet(item, 'vendor', today),
    factBullet(item, 'department', today),
    factBullet(item, 'budget', today),
    factBullet(item, 'contractDates', today),
  ].filter((line): line is string => Boolean(line));
  const request = [
    factBullet(item, 'requestor', today),
    factBullet(item, 'created', today),
    factBullet(item, 'workflow', today),
  ].filter((line): line is string => Boolean(line));
  const documentLines = item.aiDocuments.length
    ? ['', 'Documents', factBullet(item, 'documents', today)].filter((line): line is string => Boolean(line))
    : [];
  return [
    titleWithCode(item),
    '',
    'Contract details',
    ...details,
    '',
    'Request and workflow',
    ...request,
    ...documentLines,
  ].join('\n');
}

function levelSentence(level: ContractWorkflowLevel): string {
  const role = level.roleName?.trim() || 'This level';
  const status = level.workflowStatus ?? 'unknown';
  const who = level.workflowApproverName?.trim();
  const comment = level.approvalComments?.trim();
  const actor = who ? ` (${who})` : '';
  const note = comment ? `: ${comment}` : '';
  return `${level.levelOrder ?? '?'}. ${role} is ${status}${actor}${note}`;
}

function workflowCard(item: ContractAskAiItem): string {
  const status = item.formSubmissionStatus ? ` is ${item.formSubmissionStatus}` : '';
  const head = `${titleWithCode(item)}${status}.`;
  const ladder = [...item.workflowLevels]
    .sort((a, b) => (a.levelOrder ?? 0) - (b.levelOrder ?? 0))
    .map(levelSentence)
    .join('\n');
  return ladder ? `${head}\n${ladder}` : head;
}

export function formatContractListProse(
  total: number,
  items: ContractAskAiItem[],
  today = new Date().toISOString().slice(0, 10),
): string {
  const noun = total === 1 ? 'contract' : 'contracts';
  if (!items.length) return `Total ${total} ${noun}. No matching contracts.`;
  const more = total > items.length ? `\nShowing ${items.length} of ${total}.` : '';
  return `Total ${total} ${noun}.\n${items.map((item, index) => listBlock(item, index, today)).join('\n')}${more}`;
}

export function formatContractDetailProse(
  item: ContractAskAiItem | undefined,
  focus: 'summary' | 'workflow' | 'auto',
  asked?: ContractDetailFact[],
  today = new Date().toISOString().slice(0, 10),
): string {
  if (!item) return 'No matching contract.';
  if (focus === 'workflow') return workflowCard(item);
  if (asked?.length) {
    const lines = asked
      .map((fact) => factBullet(item, fact, today))
      .filter((line): line is string => Boolean(line));
    return lines.length ? `${titleWithCode(item)}\n${lines.join('\n')}` : `${titleWithCode(item)}\nNot set`;
  }
  return detailCard(item, today);
}

function contractOneFact(item: ContractAskAiItem, fact: ContractDetailFact): AskAiVisual | null {
  if (fact === 'workflow' || fact === 'documents') return null;
  if (fact === 'budget') {
    const note = money(item);
    return note ? statVisual('Budget', note) : null;
  }
  if (fact === 'renewal' && item.renewalDaysLeft != null) return statVisual('Days left', item.renewalDaysLeft);
  const date =
    fact === 'contractEnd'
      ? day(item.contractEndDate)
      : fact === 'contractStart'
        ? day(item.contractStartDate)
        : fact === 'created'
          ? day(item.createdAt)
          : fact === 'contractDates'
            ? [day(item.contractStartDate), day(item.contractEndDate)].filter(Boolean).join(' to ')
            : null;
  if (date) {
    const label =
      fact === 'contractEnd' ? 'End date' : fact === 'contractStart' ? 'Start date' : fact === 'created' ? 'Created' : 'Contract dates';
    return statVisual(label, date);
  }
  return null;
}

export function contractListVisual(
  message: string,
  total: number,
  items: ContractAskAiItem[],
  today = new Date().toISOString().slice(0, 10),
): AskAiVisual | null {
  const noun = total === 1 ? 'contract' : 'contracts';
  return listVisual(
    message,
    total,
    noun,
    items.map((item) => ({
      label: titleWithCode(item),
      amount: item.budgetValue,
      status: listStatus(item),
      date: day(item.contractEndDate),
      daysLeft: item.renewalDaysLeft,
    })),
    today,
  );
}

export function contractDetailVisual(
  item: ContractAskAiItem | undefined,
  focus: 'summary' | 'workflow' | 'auto',
  asked?: ContractDetailFact[],
): AskAiVisual | null {
  if (!item || focus === 'workflow' || !asked?.length) return null;
  if (asked.length === 1) return contractOneFact(item, asked[0]);
  return null;
}
