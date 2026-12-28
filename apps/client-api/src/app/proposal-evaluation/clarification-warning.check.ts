/**
 * Run: pnpm exec tsx apps/client-api/src/app/proposal-evaluation/clarification-warning.check.ts
 */
import assert from 'node:assert/strict';
import { PROPOSAL_STATUS } from './proposal-evaluation.constants.js';
import {
  buildPageClarificationWarningMessage,
  buildProposalClarificationWarningMessage,
  buildPageWarningFromMap,
  isClarificationWarningActive,
  isProposalClarificationWarningEligible,
  resolveClarificationWarnings,
  resolveClarificationEndDate,
  resolveSingleProposalClarificationWarning,
} from './clarification-warning.js';

const today = new Date('2026-08-26T12:00:00.000Z');

assert.equal(isClarificationWarningActive(null, today), true);
assert.equal(
  isClarificationWarningActive(new Date('2026-08-30'), today),
  true,
);
assert.equal(
  isClarificationWarningActive(new Date('2026-08-25'), today),
  false,
);

assert.equal(isProposalClarificationWarningEligible(PROPOSAL_STATUS.UNDER_REVIEW), true);
assert.equal(
  isProposalClarificationWarningEligible(PROPOSAL_STATUS.NEED_CLARIFICATION),
  true,
);
assert.equal(isProposalClarificationWarningEligible(PROPOSAL_STATUS.SUBMITTED), false);
assert.equal(isProposalClarificationWarningEligible(PROPOSAL_STATUS.SELECTED), false);

assert.equal(
  buildProposalClarificationWarningMessage('2026-08-30'),
  'Clarification pending until 2026-08-30',
);
assert.equal(
  buildPageClarificationWarningMessage([
    { vendorName: 'Acme Corp', closedAt: '2026-08-30' },
  ]),
  'Clarification pending for Acme Corp (until 2026-08-30).',
);
assert.equal(
  buildPageClarificationWarningMessage([
    { vendorName: 'A', closedAt: '2026-08-30' },
    { vendorName: 'B', closedAt: '2026-09-01' },
    { vendorName: 'C', closedAt: null },
  ]),
  'Clarification pending for 3 proposals before their deadlines.',
);
assert.equal(buildPageClarificationWarningMessage([]), null);

const openIds = new Set(['p-1', 'p-2']);
const endByVendor = new Map<string, Date | null>([
  ['v-1', new Date('2026-08-30')],
  ['v-2', new Date('2026-08-30')],
]);
const warnings = resolveClarificationWarnings({
  proposals: [
    {
      proposalId: 'p-1',
      vendorId: 'v-1',
      vendorName: 'Acme',
      status: PROPOSAL_STATUS.UNDER_REVIEW,
    },
    {
      proposalId: 'p-2',
      vendorId: 'v-2',
      vendorName: 'Beta',
      status: PROPOSAL_STATUS.SUBMITTED,
    },
    {
      proposalId: 'p-3',
      vendorId: 'v-1',
      vendorName: 'Gamma',
      status: PROPOSAL_STATUS.NEED_CLARIFICATION,
    },
  ],
  openClarificationProposalIds: openIds,
  closedAtByVendorId: endByVendor,
  today,
});
assert.equal(warnings.size, 1);
assert.equal(warnings.get('p-1')?.warningMessage, 'Clarification pending until 2026-08-30');

const pageWarn = buildPageWarningFromMap(warnings);
assert.equal(pageWarn.isWarning, true);
assert.equal(
  pageWarn.warningMessage,
  'Clarification pending for Acme (until 2026-08-30).',
);

const single = resolveSingleProposalClarificationWarning({
  status: PROPOSAL_STATUS.NEED_CLARIFICATION,
  hasOpenClarification: true,
  closedAt: new Date('2026-09-01'),
  today,
});
assert.equal(single.isWarning, true);
assert.equal(single.closedAt, '2026-09-01');

const ineligible = resolveSingleProposalClarificationWarning({
  status: PROPOSAL_STATUS.SELECTED,
  hasOpenClarification: true,
  closedAt: new Date('2026-09-01'),
  today,
});
assert.equal(ineligible.isWarning, false);

const staleInvitation = resolveClarificationWarnings({
  proposals: [
    {
      proposalId: 'p-1',
      vendorId: 'v-1',
      vendorName: 'Acme',
      status: PROPOSAL_STATUS.NEED_CLARIFICATION,
    },
  ],
  openClarificationProposalIds: new Set(['p-1']),
  closedAtByProposalId: new Map([
    ['p-1', new Date('2026-08-30')],
  ]),
  closedAtByVendorId: new Map([['v-1', new Date('2026-08-25')]]),
  today,
});
assert.equal(staleInvitation.size, 1);
assert.equal(
  resolveClarificationEndDate(
    'p-1',
    'v-1',
    new Map([['p-1', new Date('2026-08-30')]]),
    new Map([['v-1', new Date('2026-08-25')]]),
  )!.toISOString().slice(0, 10),
  '2026-08-30',
);

console.log('clarification-warning.check.ts: ok');
