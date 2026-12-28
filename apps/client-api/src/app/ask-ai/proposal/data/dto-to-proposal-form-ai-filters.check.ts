/**
 * Smoke: proposal Ask AI DTO → get_proposal_form_ai jsonb filters.
 * Run: npx tsx apps/client-api/src/app/ask-ai/proposal/data/dto-to-proposal-form-ai-filters.check.ts
 */
import assert from 'node:assert/strict';
import {
  ASK_AI_DEFAULT_PAGE_SIZE,
  ALLOWED_FILTER_KEYS,
  PROPOSAL_ASK_AI_SORT_COLUMNS,
  dtoToProposalFormAiFilters,
  resolveAskAiPage,
  resolveAskAiSort,
} from './dto-to-proposal-form-ai-filters.js';

assert.equal(ASK_AI_DEFAULT_PAGE_SIZE, 10);
assert.ok(ALLOWED_FILTER_KEYS.has('proposalStatus'));
assert.ok(ALLOWED_FILTER_KEYS.has('isCurrentApprover'));
assert.ok(ALLOWED_FILTER_KEYS.has('proposalAmountMin'));
assert.ok(ALLOWED_FILTER_KEYS.has('vendorInvitationSent'));
assert.ok(ALLOWED_FILTER_KEYS.has('proposalEvaluationStarted'));
assert.ok(ALLOWED_FILTER_KEYS.has('clarificationEndDateFrom'));
assert.ok(ALLOWED_FILTER_KEYS.has('evaluationStartDateFrom'));
assert.ok(ALLOWED_FILTER_KEYS.has('openClarificationCountMin'));
assert.ok(PROPOSAL_ASK_AI_SORT_COLUMNS.includes('proposalSubmissionDate'));
assert.ok(!ALLOWED_FILTER_KEYS.has('declaration'), 'deferred');
assert.ok(!ALLOWED_FILTER_KEYS.has('email'), 'email is p_email only');
assert.ok(!ALLOWED_FILTER_KEYS.has('proposalAmountGt'));
assert.ok(!ALLOWED_FILTER_KEYS.has('rfpSubmissionId'));

assert.deepEqual(resolveAskAiPage({}), { page: 1, pageSize: 10 });
assert.deepEqual(resolveAskAiPage({ page: '2', pageSize: '20' }), {
  page: 2,
  pageSize: 20,
});
assert.deepEqual(resolveAskAiPage({ pageSize: '999' }), {
  page: 1,
  pageSize: 100,
});

const filters = dtoToProposalFormAiFilters({
  proposalStatus: 'selected',
  isCurrentApprover: 'true',
  roleName: 'EGM',
  proposalAmountMin: '1000',
  vendorInvitationSent: 'Manual',
  page: '1',
  pageSize: '10',
});
assert.equal(filters.proposalStatus, 'selected');
assert.equal(filters.isCurrentApprover, true);
assert.equal(filters.vendorInvitationSent, 'manual');
assert.equal(filters.page, undefined);

// Multi-value completed → selected + rejected
assert.deepEqual(
  dtoToProposalFormAiFilters({
    proposalStatus: 'selected,rejected',
  }).proposalStatus,
  ['selected', 'rejected'],
);

assert.equal(
  dtoToProposalFormAiFilters({ proposalStatus: 'submitted' }).proposalStatus,
  'submitted',
);
assert.equal(
  dtoToProposalFormAiFilters({ proposalStatus: 'under review' }).proposalStatus,
  'under review',
);
assert.equal(
  dtoToProposalFormAiFilters({ proposalStatus: 'need_clarification' })
    .proposalStatus,
  'need_clarification',
);
assert.equal(
  dtoToProposalFormAiFilters({ proposalStatus: 'open' }).proposalStatus,
  'open',
);
assert.equal(
  dtoToProposalFormAiFilters({ openClarificationCountMin: '1' })
    .openClarificationCountMin,
  1,
);
// Disallowed / unknown statuses dropped
assert.equal(
  dtoToProposalFormAiFilters({ proposalStatus: 'shortlisted' }).proposalStatus,
  undefined,
);
assert.equal(
  dtoToProposalFormAiFilters({ invitationStatus: 'sent' }).invitationStatus,
  undefined,
);
assert.equal(
  dtoToProposalFormAiFilters({ invitationStatus: 'responded' })
    .invitationStatus,
  'responded',
);
assert.equal(
  dtoToProposalFormAiFilters({ evaluationStatus: 'skipped' }).evaluationStatus,
  'skipped',
);
assert.equal(
  dtoToProposalFormAiFilters({ approvalStatus: 'pending' }).approvalStatus,
  'pending',
);

// SQL compares *From/*To as dates — pass YYYY-MM-DD through as-is
{
  const f = dtoToProposalFormAiFilters({
    invitationAtFrom: '2026-09-01',
    invitationAtTo: '2026-09-30',
    awardedDateTo: '2026-09-30T10:00:00Z',
    withdrawDateTo: '2026-09-30',
    sortColumns: 'proposalAmount',
    sortOrder: 'ASC',
  });
  assert.equal(f.invitationAtFrom, '2026-09-01');
  assert.equal(f.invitationAtTo, '2026-09-30');
  assert.equal(f.awardedDateTo, '2026-09-30T10:00:00Z');
  assert.equal(f.withdrawDateTo, '2026-09-30');
  assert.equal('sortColumns' in f, false);
}

assert.deepEqual(
  resolveAskAiSort({ sortColumns: 'proposalAmount,nope', sortOrder: 'asc' }),
  { columns: ['proposalAmount'], order: 'ASC' },
);
assert.deepEqual(resolveAskAiSort({}), { columns: null, order: 'DESC' });

const ids = dtoToProposalFormAiFilters({
  proposalSubmissionId: 'a, b',
});
assert.deepEqual(ids.proposalSubmissionId, ['a', 'b']);

console.log('dto-to-proposal-form-ai-filters.check.ts: ok');
