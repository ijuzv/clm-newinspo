/**
 * Run: pnpm exec tsx apps/client-api/src/app/proposal-evaluation/proposal-evaluation.actions.check.ts
 */
import assert from 'node:assert/strict';
import {
  FINAL_EVALUATION_ACTIONS,
  isProposalEvaluationAction,
  NON_FINAL_EVALUATION_ACTIONS,
  PROPOSAL_EVALUATION_ACTION,
} from './proposal-evaluation.actions.js';
import {
  CLARIFICATION_STATUS,
  EVALUATION_APPROVAL_STATUS,
  EVALUATION_BULK_COMMENT,
  EVALUATION_RECOMMENDATION,
  EVALUATION_STEP_UI_STATUS,
  PROPOSAL_STATUS,
  RFP_AWARD_STATUS,
} from './proposal-evaluation.constants.js';
import {
  actionRequiresProposalId,
  actionRequiresScores,
} from './dto/parse-body.js';

assert.equal(isProposalEvaluationAction('RECOMMEND'), true);
assert.equal(isProposalEvaluationAction('approve'), false);
assert.equal(
  NON_FINAL_EVALUATION_ACTIONS.includes(PROPOSAL_EVALUATION_ACTION.AWARD),
  false,
);
assert.equal(
  FINAL_EVALUATION_ACTIONS.includes(PROPOSAL_EVALUATION_ACTION.AWARD),
  true,
);
assert.equal(actionRequiresProposalId('RECOMMEND'), true);
assert.equal(actionRequiresProposalId('COMPLETE_ALL'), false);
assert.equal(actionRequiresScores('DO_NOT_RECOMMEND', true), true);
assert.equal(actionRequiresScores('DO_NOT_RECOMMEND', false), false);
assert.equal(actionRequiresScores('SKIP', true), false);
assert.equal(actionRequiresScores('COMPLETE_ALL', true), false);

// Level advance + next-approver mail: COMPLETE_ALL / SKIP only.
// Per-proposal RECOMMEND / DO_NOT_RECOMMEND / REQUEST_CLARIFICATION must not advance.
const advancesSharedEvaluationLevel = (action: string) =>
  action === PROPOSAL_EVALUATION_ACTION.COMPLETE_ALL ||
  action === PROPOSAL_EVALUATION_ACTION.SKIP;
assert.equal(advancesSharedEvaluationLevel('RECOMMEND'), false);
assert.equal(advancesSharedEvaluationLevel('DO_NOT_RECOMMEND'), false);
assert.equal(advancesSharedEvaluationLevel('REQUEST_CLARIFICATION'), false);
assert.equal(advancesSharedEvaluationLevel('COMPLETE_ALL'), true);
assert.equal(advancesSharedEvaluationLevel('SKIP'), true);

assert.equal(EVALUATION_APPROVAL_STATUS.COMPLETED, 'completed');
assert.equal(EVALUATION_APPROVAL_STATUS.SUBMITTED, 'submitted');
assert.equal(PROPOSAL_STATUS.UNDER_REVIEW, 'under_review');
assert.equal(PROPOSAL_STATUS.NEED_CLARIFICATION, 'need_clarification');
assert.equal(PROPOSAL_STATUS.SELECTED, 'selected');
assert.equal(PROPOSAL_STATUS.REJECTED, 'rejected');
assert.equal(EVALUATION_RECOMMENDATION.RECOMMEND, 'recommend');
assert.equal(EVALUATION_RECOMMENDATION.DO_NOT_RECOMMEND, 'do_not_recommend');
assert.equal(RFP_AWARD_STATUS.AWARDED, 'awarded');
assert.equal(RFP_AWARD_STATUS.DRAFT, 'draft');
assert.equal(CLARIFICATION_STATUS.OPEN, 'open');
assert.equal(EVALUATION_STEP_UI_STATUS.IN_PROGRESS, 'IN_PROGRESS');
assert.equal(EVALUATION_BULK_COMMENT.SKIP, 'Skipped');

console.log('proposal-evaluation.actions.check.ts: ok');
