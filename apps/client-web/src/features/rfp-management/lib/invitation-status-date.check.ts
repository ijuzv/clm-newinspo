/**
 * Run: pnpm exec tsx apps/client-web/src/features/rfp-management/lib/invitation-status-date.check.ts
 */
import assert from 'node:assert/strict';
import {
  hideInvitationDetailColumns,
  invitationStatusDate,
  isMyApprovalsProposalRow,
  isProposalViewHidden,
  isRfpPendingApproval,
  notRespondedInvitationCount,
  isRfpPublished,
  isRfpReferBack,
  isRfpRejected,
  proposalStatusDate,
} from './invitation-status-date.js';

assert.equal(
  invitationStatusDate({
    invitationStatus: 'responded',
    viewedAt: '2026-01-01',
    respondedAt: '2026-02-01',
    declinedAt: null,
    invitationAt: null,
    expiredAt: null,
  }),
  '2026-02-01',
);

assert.equal(
  proposalStatusDate(
    { proposalStatus: 'under_review', submittedDate: '2026-03-01' },
    null,
  ),
  '2026-03-01',
);

assert.equal(isRfpPendingApproval('pending approval'), true);
assert.equal(isRfpPendingApproval('open'), false);
assert.equal(isRfpRejected('rejected'), true);
assert.equal(isRfpRejected('REJECTED'), true);
assert.equal(isRfpRejected('pending_approval'), false);
assert.equal(isRfpReferBack('refer back'), true);
assert.equal(isRfpReferBack('refer_back'), true);
assert.equal(isRfpReferBack('referback'), true);
assert.equal(isRfpReferBack('pending_approval'), false);
assert.equal(isRfpPublished('published'), true);
assert.equal(isRfpPublished('PUBLISHED'), true);
assert.equal(isRfpPublished('open'), false);

assert.equal(hideInvitationDetailColumns('pending approval'), true);
assert.equal(hideInvitationDetailColumns('rejected'), true);
assert.equal(hideInvitationDetailColumns('refer back'), true);
assert.equal(hideInvitationDetailColumns('published'), true);
assert.equal(hideInvitationDetailColumns('under_evaluation'), false);

assert.equal(isProposalViewHidden('Open'), true);
assert.equal(isProposalViewHidden('declined'), true);
assert.equal(isProposalViewHidden('under_review'), false);

assert.equal(
  isMyApprovalsProposalRow({ proposalStatus: 'open', isView: false }),
  false,
);
assert.equal(
  isMyApprovalsProposalRow({ proposalStatus: 'declined', isView: false }),
  false,
);
assert.equal(
  isMyApprovalsProposalRow({
    proposalStatus: 'under_review',
    canEvaluate: true,
  }),
  true,
);
assert.equal(
  isMyApprovalsProposalRow({
    proposalStatus: 'withdrawn',
    isView: true,
  }),
  true,
);
assert.equal(
  isMyApprovalsProposalRow({
    proposalStatus: 'under_review',
    isView: false,
    canEvaluate: false,
    canSelectProposal: false,
  }),
  false,
);

assert.equal(
  notRespondedInvitationCount({
    totalInvited: 5,
    responded: 3,
    declined: 1,
  }),
  1,
);
assert.equal(
  notRespondedInvitationCount({
    totalInvited: 2,
    responded: 2,
    declined: 1,
  }),
  0,
);

console.log('invitation-status-date.check.ts: ok');
