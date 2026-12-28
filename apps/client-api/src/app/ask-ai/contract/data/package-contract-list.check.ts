/**
 * Run: npx tsx apps/client-api/src/app/ask-ai/contract/data/package-contract-list.check.ts
 */
import assert from 'node:assert/strict';
import {
  dtoToContractFormAiFilters,
  resolveAskAiPage,
  resolveAskAiSort,
  resolveAskAiTabs,
} from './dto-to-contract-form-ai-filters.js';
import { packageContractRows } from './package-contract-list.js';
import {
  askedContractPageSize,
  formatContractDetailProse,
  formatContractListProse,
  tabsForContractQuestion,
  useContractTitle,
} from '../chat/package-contract.js';
import { resolveContractAskAiClock } from '../chat/contract-ask-ai-clock.js';
import { askAiUnknownStatusProse, askAiUnknownStatuses } from '../chat/contract-ask-ai-status.js';

const filters = dtoToContractFormAiFilters({
  tabTypes: 'pendingApproval, contractRepository',
  sortColumns: 'title,budgetValue',
  sortOrder: 'ASC',
  email: 'sneaky@example.com',
  tabType: 'myRequest',
  linkedContracts: '[]',
  aiDocuments: '[]',
  conditionMatch: 'amount > 1',
  approvalComments: 'looks fine',
  workflowSetupName: 'Legal',
  formSubmissionStatus: 'Pending Approval, rejected, pending',
  workflowStatus: 'referback, approved',
  contractRepositoryStatus: 'cancelled, active',
  isCurrentApprover: 'true',
  roleName: 'EGM',
  pageSize: '30',
  budgetMin: '10',
});

assert.equal('email' in filters, false);
assert.equal('tabType' in filters, false);
assert.equal('linkedContracts' in filters, false);
assert.equal('aiDocuments' in filters, false);
assert.equal('conditionMatch' in filters, false);
assert.equal('approvalComments' in filters, false);
assert.equal('sortColumns' in filters, false);
assert.equal('workflowSetupName' in filters, false);
assert.deepEqual(filters.formSubmissionStatus, ['rejected', 'pending']);
assert.deepEqual(filters.workflowStatus, ['referback', 'approved']);
assert.equal(filters.contractRepositoryStatus, 'active');
assert.equal(filters.isCurrentApprover, true);
assert.equal(filters.roleName, 'EGM');
assert.equal(filters.budgetMin, 10);
assert.deepEqual(resolveAskAiTabs('pendingApproval, myContracts'), ['pendingApproval']);
assert.deepEqual(resolveAskAiTabs('contractRepository'), [
  'contractRepositoryMy',
  'contractRepositoryTeam',
]);
assert.deepEqual(resolveAskAiTabs('contractRepositoryMy'), ['contractRepositoryMy']);
assert.equal(resolveAskAiTabs('not-a-tab'), null);
assert.deepEqual(resolveAskAiSort({ sortColumns: 'title,nope', sortOrder: 'asc' }), {
  columns: ['title'],
  order: 'ASC',
});
assert.deepEqual(resolveAskAiSort({}), { columns: null, order: 'DESC' });
assert.deepEqual(resolveAskAiPage({}), { page: 1, pageSize: 10 });
assert.deepEqual(resolveAskAiPage({ pageSize: '30' }), { page: 1, pageSize: 30 });
assert.equal(resolveAskAiPage({ pageSize: '500' }).pageSize, 100);

const packed = packageContractRows(
  [
    {
      totalRowCount: 4,
      totalBudgetSum: 44000,
      submissionId: 'c1',
      formSubmissionsCode: 'FS-1',
      title: 'Laptops',
      formSubmissionStatus: 'pending',
      contractRepositoryStatus: 'cancelled',
      roleName: 'Finance',
      isCurrentApprover: false,
      levelOrder: 1,
      workflowStatus: 'rejected',
      budgetValue: 22000,
      budgetCurrency: 'USD',
      contractEndDate: '2026-09-20T00:00:00.000Z',
      linkedContracts: [{ contractCode: 'CTR-1' }],
      aiDocumentSummary: [{ filename: 'msa.pdf', summary: 'Master terms' }],
      approvalComments: 'Signed off',
    },
    {
      totalRowCount: 4,
      totalBudgetSum: 44000,
      submissionId: 'c1',
      formSubmissionsCode: 'FS-1',
      title: 'Laptops',
      formSubmissionStatus: 'pending',
      roleName: 'EGM',
      isCurrentApprover: true,
      levelOrder: 2,
      workflowStatus: 'pending',
      budgetValue: 22000,
      budgetCurrency: 'USD',
      contractEndDate: '2026-09-20',
    },
  ],
  { isCurrentApprover: true, roleName: 'EGM' },
);

assert.equal(packed.totalContracts, 4);
assert.equal(packed.totalBudgetSum, 44000);
assert.equal(packed.items.length, 1);
assert.equal(packed.items[0]!.formSubmissionStatus, 'pending');
assert.equal(packed.items[0]!.contractRepositoryStatus, null);
assert.equal('linkedContracts' in packed.items[0]!, false);
assert.deepEqual(packed.items[0]!.aiDocuments, [{ filename: 'msa.pdf', summary: 'Master terms' }]);
assert.equal(packed.items[0]!.workflowLevels[0]!.workflowStatus, 'rejected');
assert.equal(packed.items[0]!.workflowLevels[0]!.approvalComments, 'Signed off');
assert.equal('conditionMatch' in packed.items[0]!.workflowLevels[0]!, false);
assert.equal(packed.items[0]!.workflowLevels[1]!.matchesAsk, true);
assert.equal(packed.items[0]!.contractEndDate, '2026-09-20');

const today = '2026-10-21';
assert.match(
  formatContractDetailProse(packed.items[0], 'workflow', undefined, today),
  /1\. Finance is rejected: Signed off/,
);
assert.match(
  formatContractDetailProse(packed.items[0], 'summary', ['documents'], today),
  /msa\.pdf: Master terms/,
);
const prose = formatContractListProse(4, packed.items, today);
assert.match(prose, /^Total 4 contracts\./);
assert.match(prose, /Showing 1 of 4/);
assert.match(
  prose,
  /1\. Laptops \(FS-1\) is Pending with a value of USD 22,000 and expired on 2026-09-20\./,
);
const inRepository = {
  ...packed.items[0]!,
  inContractRepository: true,
  contractRepositoryStatus: 'active',
  contractCode: 'CTR-1',
};
assert.match(
  formatContractListProse(1, [inRepository], today),
  /1\. Laptops \(CTR-1\) is Active with a value of USD 22,000 and expired on 2026-09-20\./,
);
assert.equal(askedContractPageSize('highest value contracts'), 10);
assert.equal(askedContractPageSize('give all'), 100);
assert.equal(askedContractPageSize('top 5'), 5);
assert.equal(askedContractPageSize('show me 20 contracts'), 20);
assert.equal(
  tabsForContractQuestion('how many contracts are in my repository'),
  'contractRepositoryMy,contractRepositoryTeam',
);
assert.equal(
  tabsForContractQuestion('how many contracts are in lifecycle'),
  'myRequest,teamRequest,pendingApproval,approvedRequest,esignInitiated',
);
assert.equal(tabsForContractQuestion('my contracts'), null);
assert.equal(tabsForContractQuestion('my requests in the lifecycle'), null);

const detail = formatContractDetailProse(packed.items[0], 'summary', ['budget', 'contractEnd'], today);
assert.match(detail, /^Laptops \(FS-1\)\n• Budget: USD 22,000\n• Expired on: 2026-09-20$/);

const card = formatContractDetailProse(
  {
    ...packed.items[0]!,
    contractCode: 'CTR-ACNE-0005',
    vendorName: 'Acme Corporation',
    FormSubmissionDepartmentName: 'Operations',
    contractStartDate: '2026-01-01',
    contractEndDate: '2027-02-12',
    requestorName: 'Jane Doe',
    createdAt: '2026-03-01',
    workflowLevels: [
      {
        ...packed.items[0]!.workflowLevels[1]!,
        roleName: 'Finance',
        workflowStatus: 'pending',
        isCurrentApprover: true,
        esign: false,
        levelOrder: 1,
      },
    ],
  },
  'summary',
  undefined,
  today,
);
assert.match(card, /^Regional Supply Agreement|^Laptops/);
assert.match(card, /Contract details\n• Status: Pending/);
assert.match(card, /• Budget: USD 22,000/);
assert.match(card, /• Contract dates: 2026-01-01 to 2027-02-12/);
assert.match(card, /Request and workflow\n• Requestor: Jane Doe/);
assert.match(card, /• Current workflow: Pending at Finance/);

const executed = formatContractDetailProse(
  {
    ...packed.items[0]!,
    title: 'Repo Suspended Pack',
    contractCode: 'CTR-ACNE-9004',
    formSubmissionStatus: 'executed',
    workflowLevels: [
      {
        ...packed.items[0]!.workflowLevels[1]!,
        roleName: 'EGM',
        workflowStatus: 'approved',
        isCurrentApprover: false,
        levelOrder: 3,
      },
    ],
  },
  'summary',
  undefined,
  today,
);
assert.match(executed, /• Current workflow: Executed at EGM/);

const workflow = formatContractDetailProse(
  {
    ...packed.items[0]!,
    title: 'Regional Supply Agreement',
    workflowLevels: [
      {
        ...packed.items[0]!.workflowLevels[1]!,
        roleName: 'Finance',
        workflowStatus: 'pending',
        isCurrentApprover: true,
        esign: false,
        levelOrder: 1,
      },
      {
        ...packed.items[0]!.workflowLevels[1]!,
        roleName: 'Legal',
        workflowStatus: 'upcoming',
        isCurrentApprover: false,
        esign: true,
        levelOrder: 2,
      },
    ],
  },
  'workflow',
);
assert.match(
  workflow,
  /Regional Supply Agreement \(FS-1\) is pending\.\n1\. Finance is pending\n2\. Legal is upcoming/,
);

const clock = resolveContractAskAiClock(new Date('2026-10-21T12:00:00.000Z'));
assert.equal(clock.today, '2026-10-21');
assert.equal(clock.thisMonthFrom, '2026-10-01');

const held = askAiUnknownStatuses({ formSubmissionStatus: 'hold' });
assert.deepEqual(held.blocked, ['hold']);
assert.equal(askAiUnknownStatusProse(held.blocked), 'There is no status named hold; showing no results.');
const mixed = askAiUnknownStatuses({ contractRepositoryStatus: ['cancelled', 'active'] });
assert.deepEqual(mixed.blocked, []);
assert.deepEqual(mixed.dropped, ['cancelled']);
assert.deepEqual(askAiUnknownStatuses({ formSubmissionStatus: 'rejected' }).blocked, []);

const named = { contractName: 'LC Pending L1 SLA Anyone' };
useContractTitle(named);
assert.deepEqual(named, { title: 'LC Pending L1 SLA Anyone' });
const both = { contractName: 'Repo name', title: 'Form name' };
useContractTitle(both);
assert.deepEqual(both, { title: 'Form name' });

console.log('package-contract-list.check.ts: ok');
