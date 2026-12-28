/**
 * Smoke: Ask AI proposal status vocab.
 * Run: npx tsx apps/client-api/src/app/ask-ai/proposal/chat/proposal-ask-ai-status.check.ts
 */
import assert from 'node:assert/strict';
import {
  INVITATION_CASCADE_VIEWED,
  PROPOSAL_STATUS_FILTER_SET,
  parseAskAiStatusList,
  proposalAskAiStatusPromptBlock,
  resolveProposalStatusBreakdown,
  visibleApprovalStatus,
  visibleEvaluationStatus,
  visibleInvitationStatus,
  visibleProposalStatus,
} from './proposal-ask-ai-status.js';

assert.equal(visibleProposalStatus('Selected'), 'selected');
assert.equal(visibleProposalStatus('submitted'), 'submitted');
assert.equal(visibleProposalStatus('Under Review'), 'under review');
assert.equal(visibleProposalStatus('shortlisted'), null);
assert.equal(visibleInvitationStatus('VIEWED'), 'viewed');
assert.equal(visibleProposalStatus('open'), 'open');
assert.equal(visibleProposalStatus('need_clarification'), 'need_clarification');
assert.equal(visibleProposalStatus('Need Clarification'), 'need_clarification');
assert.equal(visibleInvitationStatus('open'), null);
assert.equal(visibleEvaluationStatus('completed'), 'completed');
assert.equal(visibleEvaluationStatus('draft'), null);
assert.equal(visibleApprovalStatus('Pending'), 'pending');
assert.equal(visibleApprovalStatus('referback'), null);

assert.deepEqual(
  parseAskAiStatusList('selected,rejected', PROPOSAL_STATUS_FILTER_SET),
  ['selected', 'rejected'],
);
assert.deepEqual(
  parseAskAiStatusList(['Selected', 'draft'], PROPOSAL_STATUS_FILTER_SET),
  ['selected'],
);

assert.deepEqual([...INVITATION_CASCADE_VIEWED], ['viewed', 'responded']);

assert.equal(
  resolveProposalStatusBreakdown({ statusBreakdown: 'invitation' }),
  'invitationStatus',
);
assert.equal(
  resolveProposalStatusBreakdown({
    statusBreakdown: 'auto',
    invitationStatus: ['viewed', 'responded'],
  }),
  'invitationStatus',
);
assert.equal(
  resolveProposalStatusBreakdown({
    statusBreakdown: 'auto',
    proposalStatus: 'selected,rejected',
  }),
  'proposalStatus',
);
assert.equal(
  resolveProposalStatusBreakdown({ statusBreakdown: 'auto' }),
  null,
);
assert.equal(
  resolveProposalStatusBreakdown({ statusBreakdown: 'none' }),
  null,
);

const block = proposalAskAiStatusPromptBlock('me@example.com');
assert.match(
  block,
  /submitted \| open \| under review \| need_clarification \| selected \| rejected/,
);
assert.match(block, /statusBreakdown=invitation/);
assert.match(block, /\[viewed, responded\]/);
assert.match(block, /OMIT invitationStatus/);
assert.doesNotMatch(block, /\[invited, viewed, responded\]/);
assert.match(block, /workflow\/approval level waiting/);
assert.match(block, /recommend \/ not-recommend/);
assert.match(block, /ask a short clarification/);
assert.match(block, /proposalEvaluationApproverEmail=<that exact email>/);
assert.match(block, /me@example\.com/);
assert.match(block, /openClarificationCountMin=1/);
assert.match(block, /clarification pending/);
assert.doesNotMatch(block, /approverIsMe=true/);
assert.doesNotMatch(block, /shortlisted/);

console.log('proposal-ask-ai-status.check.ts: ok');
