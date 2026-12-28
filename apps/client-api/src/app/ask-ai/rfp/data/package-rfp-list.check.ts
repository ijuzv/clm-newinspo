/**
 * Run: npx tsx apps/client-api/src/app/ask-ai/rfp/data/package-rfp-list.check.ts
 */
import assert from 'node:assert/strict';
import {
  dtoToRfpFormAiFilters,
  resolveAskAiPage,
  resolveAskAiSort,
  resolveAskAiTabs,
} from './dto-to-rfp-form-ai-filters.js';
import { packageRfpRows } from './package-rfp-list.js';
import { formatRfpDetailProse, formatRfpListProse } from '../chat/package-rfp.js';
import { resolveRfpAskAiClock } from '../chat/rfp-ask-ai-clock.js';

const filters = dtoToRfpFormAiFilters({
  tabTypes: 'pendingapproval, approved',
  email: 'sneaky@example.com',
  tabType: 'myRequest',
  evaluationStartDate: '2026-01-01',
  requesterName: 'Ada',
  rfpStatus: 'Pending Approval, refer back, open, rejected',
  isCurrentApprover: 'true',
  roleName: 'EGM',
  pageSize: '30',
  budgetMin: '10',
  sortColumns: 'title,budgetValue',
  sortOrder: 'ASC',
});

assert.equal('email' in filters, false);
assert.equal('tabType' in filters, false);
assert.equal('evaluationStartDate' in filters, false);
assert.equal('requesterName' in filters, false);
assert.equal('sortColumns' in filters, false);
assert.equal('sortOrder' in filters, false);
assert.deepEqual(filters.rfpStatus, [
  'pending approval',
  'referback',
  'open',
  'rejected',
]);
assert.equal(filters.isCurrentApprover, true);
assert.equal(filters.roleName, 'EGM');
assert.equal(filters.budgetMin, 10);
assert.deepEqual(resolveAskAiTabs('pendingapproval, approved'), [
  'pendingApproval',
  'approvedRequest',
]);
assert.equal(resolveAskAiTabs('not-a-tab'), null);
assert.deepEqual(resolveAskAiPage({ pageSize: '30' }), { page: 1, pageSize: 30 });
assert.equal(resolveAskAiPage({ pageSize: '500' }).pageSize, 100);
assert.deepEqual(resolveAskAiSort({ sortColumns: 'title,nope', sortOrder: 'asc' }), {
  columns: ['title'],
  order: 'ASC',
});
assert.deepEqual(resolveAskAiSort({}), { columns: null, order: 'DESC' });

const packed = packageRfpRows(
  [
    {
      totalRowCount: 4,
      totalBudgetSum: 88000,
      rfpSubmissionId: 'r1',
      rfpNumber: 'RFP-1',
      title: 'Laptops',
      rfpStatus: 'pending approval',
      roleName: 'Finance',
      isCurrentApprover: false,
      setupLevelOrder: 1,
      workflowLevelStatus: 'approved',
      proposals: { proposalIds: ['p1'] },
    },
    {
      totalRowCount: 4,
      totalBudgetSum: 88000,
      rfpSubmissionId: 'r1',
      rfpNumber: 'RFP-1',
      title: 'Laptops',
      rfpStatus: 'pending approval',
      roleName: 'EGM',
      isCurrentApprover: true,
      setupLevelOrder: 2,
      workflowLevelStatus: 'pending',
    },
  ],
  { isCurrentApprover: true, roleName: 'EGM' },
);
assert.equal(packed.totalRfps, 4);
assert.equal(packed.totalBudgetSum, 88000);
assert.equal(packed.items.length, 1);
assert.deepEqual(packed.items[0]!.proposalIds, ['p1']);
assert.equal(packed.items[0]!.workflowLevels[0]!.matchesAsk, false);
assert.equal(packed.items[0]!.workflowLevels[1]!.matchesAsk, true);
assert.equal(
  formatRfpListProse(1, [
    {
      ...packed.items[0]!,
      rfpNumber: 'RFP-ACNE-9001',
      title: 'SEED RFP Pending L1',
      rfpStatus: 'pending approval',
      RfpDepartmentName: 'General',
      budgetValue: 12000,
      budgetCurrency: 'USD',
      workflowLevels: [],
    },
  ]),
  'Total 1 RFP.\n1. SEED RFP Pending L1 (RFP-ACNE-9001) is Pending Approval under General with a value of USD 12,000.',
);
assert.equal(
  formatRfpDetailProse(
    {
      ...packed.items[0]!,
      rfpNumber: 'RFP-ACNE-9003',
      title: 'SEED RFP Pending L2 Majority',
      rfpStatus: 'pending approval',
      RfpDepartmentName: 'General',
      budgetValue: 95000,
      budgetCurrency: 'USD',
      submissionDeadline: '2026-11-09',
      workflowLevels: [
        { ...packed.items[0]!.workflowLevels[0]!, setupLevelOrder: 1, roleName: 'Finance', workflowLevelStatus: 'approved', matchesAsk: false },
        { ...packed.items[0]!.workflowLevels[0]!, setupLevelOrder: 2, roleName: 'Legal', workflowLevelStatus: 'pending', matchesAsk: false },
        { ...packed.items[0]!.workflowLevels[0]!, setupLevelOrder: 3, roleName: 'EGM', workflowLevelStatus: 'upcoming', matchesAsk: false },
      ],
    },
    'workflow',
  ),
  [
    'SEED RFP Pending L2 Majority (RFP-ACNE-9003) is Pending Approval.',
    '1. Finance is approved',
    '2. Legal is pending',
    '3. EGM is upcoming',
  ].join('\n'),
);
assert.equal(
  formatRfpDetailProse(
    {
      ...packed.items[0]!,
      rfpNumber: 'RFP-ACNE-9001',
      title: 'SEED RFP Pending L1',
      rfpStatus: 'pending approval',
      rfpCategory: 'IT & software',
      RfpDepartmentName: 'General',
      budgetValue: 80000,
      budgetCurrency: 'USD',
      submissionDeadline: '2026-11-17',
      workflowLevels: [],
    },
    'summary',
    ['budget', 'deadline'],
  ),
  'SEED RFP Pending L1 (RFP-ACNE-9001)\n• Budget: USD 80,000\n• Deadline: 2026-11-17',
);
assert.equal(
  formatRfpDetailProse(
    {
      ...packed.items[0]!,
      rfpNumber: 'RFP-ACNE-9001',
      title: 'SEED RFP Pending L1',
      rfpCategory: 'IT & software',
      workflowLevels: [],
    },
    'summary',
    ['category'],
  ),
  'SEED RFP Pending L1 (RFP-ACNE-9001)\n• Category: IT & software',
);
assert.equal(
  formatRfpDetailProse(
    {
      ...packed.items[0]!,
      rfpNumber: 'RFP-ACNE-9001',
      title: 'SEED RFP Pending L1',
      rfpStatus: 'pending approval',
      workflowLevels: [
        {
          ...packed.items[0]!.workflowLevels[0]!,
          setupLevelOrder: 1,
          roleName: 'Finance',
          workflowLevelStatus: 'pending',
          matchesAsk: false,
        },
      ],
    },
    'auto',
  ).includes('Finance is pending'),
  false,
);

const oneRow = packageRfpRows([
  {
    totalRowCount: 1,
    rfpSubmissionId: 'r2',
    rfpNumber: 'RFP-2',
    rfpStatus: 'open',
    workflowLevels: [
      { setupLevelOrder: 1, roleName: 'Legal', workflowLevelStatus: 'pending' },
    ],
  },
]);
assert.equal(oneRow.items[0]!.workflowLevels.length, 1);
assert.equal(oneRow.items[0]!.workflowLevels[0]!.roleName, 'Legal');

const clock = resolveRfpAskAiClock(new Date('2026-10-20T12:00:00.000Z'));
assert.equal(clock.today, '2026-10-20');
assert.equal(clock.lastMonthFrom, '2026-09-01');
assert.equal(clock.lastMonthTo, '2026-09-30');

console.log('package-rfp-list.check: ok');
