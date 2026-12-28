/**
 * Run: npx tsx apps/client-api/src/app/ask-ai/visual.check.ts
 */
import assert from 'node:assert/strict';
import type { ContractAskAiItem } from './contract/data/package-contract-list.js';
import { contractDetailVisual, contractListVisual } from './contract/chat/package-contract.js';
import { listVisual, type ListPictureRow } from './visual.js';

const rows: ListPictureRow[] = [
  { label: 'Alpha', amount: 10, status: 'Pending', date: '2026-01-01', daysLeft: 3 },
  { label: 'Beta', amount: 40, status: 'Active', date: '2026-12-01', daysLeft: 20 },
];

const howMany = listVisual('how many contracts are in my repository', 19, 'contracts', rows);
assert(howMany?.kind === 'stats' && howMany.rows[0]?.value === 19 && !howMany.extra, 'count is a stat');

const recent = listVisual('recent contracts', 19, 'contracts', rows);
assert(recent?.kind === 'rank' && recent.caption === 'Showing 2 of 19' && recent.rows.length === 2, 'default list is a rank');

const lowest = listVisual('top 7 lowest value contracts', 19, 'contracts', rows);
assert(lowest?.kind === 'rank' && lowest.rows[0]?.value === 10, 'top n keeps the page values');

const byDate = listVisual('top 7 contracts by end date', 19, 'contracts', rows, '2026-06-01');
assert(byDate?.kind === 'timeline' && byDate.rows[0]?.tone === 'overdue' && byDate.rows[1]?.tone == null, 'date question is a timeline');

const soonest = listVisual('expiring soon', 19, 'contracts', rows);
assert(soonest?.kind === 'rank' && soonest.rows[0]?.value === 3, 'soonest ranks by days left');

const named = listVisual('waiting for my approval', 4, 'contracts', rows);
assert(named?.kind === 'status' && !named.extra, 'several statuses on a named list use a board');

const waiting = listVisual('how many are waiting for my approval', 4, 'contracts', rows);
assert(waiting?.kind === 'status' && !waiting.extra, 'how many waiting is the chart only');

const expired = listVisual('expired contracts', 4, 'contracts', rows, '2026-06-01');
assert(expired?.kind === 'timeline' && !expired.extra, 'end-date filter is the line only');

const pending = listVisual('pending contracts', 4, 'contracts', [
  { label: 'Alpha', amount: 10, status: 'Pending', date: null, daysLeft: null },
]);
assert(pending?.kind === 'rank' && !pending.extra, 'status filter is the bar only');

assert(listVisual('recent contracts', 0, 'contracts', []) == null, 'empty draws nothing');

const item = {
  title: 'Alpha',
  contractCode: 'CTR-1',
  formSubmissionStatus: 'pending',
  inContractRepository: false,
  budgetValue: 10,
  budgetCurrency: 'USD',
  contractEndDate: '2026-12-01',
  workflowLevels: [
    { roleName: 'Legal', workflowStatus: 'approved', levelOrder: 1, isCurrentApprover: false, isCompleteStep: true },
    { roleName: 'EGM', workflowStatus: 'pending', levelOrder: 2, isCurrentApprover: true, isCompleteStep: false },
  ],
  aiDocuments: [],
} as unknown as ContractAskAiItem;

assert(contractDetailVisual(item, 'summary') == null, 'a full contract has no picture');
assert(contractDetailVisual(item, 'workflow') == null, 'workflow question has no picture');
assert(contractDetailVisual(item, 'summary', ['budget'])?.kind === 'stats', 'a money field is a stat');
assert(contractDetailVisual(item, 'summary', ['documents']) == null, 'documents draw nothing');
assert(contractListVisual('how many contracts', 1, [item])?.kind === 'stats', 'contract list uses the shared choice');

console.log('visual.check ok');
