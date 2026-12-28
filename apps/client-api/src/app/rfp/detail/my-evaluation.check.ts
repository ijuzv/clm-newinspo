/**
 * Run: pnpm exec tsx apps/client-api/src/app/rfp/detail/my-evaluation.check.ts
 */
import assert from 'node:assert/strict';
import {
  EVALUATION_APPROVAL_STATUS,
  EVALUATION_RECOMMENDATION,
} from '../../proposal-evaluation/proposal-evaluation.constants.js';
import { RFP_STATUS } from '../rfp-status.js';
import { RFP_DETAIL_TAB_TYPES } from './constants/tab-types.js';
import {
  buildMyEvaluation,
  isSingleLevelEvalWorkflow,
  isSubmittedEvaluationPea,
  resolveProposalEvaluationDetail,
  type ProposalPeaRow,
} from './my-evaluation.js';

const criteria = [
  {
    id: 'c-1',
    criteriaName: 'Technical approach',
    description: 'How solid',
    weight: 50,
    maximumScore: 100,
  },
  {
    id: 'c-2',
    criteriaName: 'Price',
    description: null,
    weight: 50,
    maximumScore: 100,
  },
];

assert.deepEqual(
  buildMyEvaluation({
    eligible: false,
    criteria,
    pea: { recommendation: EVALUATION_RECOMMENDATION.RECOMMEND, comments: 'x' },
    scores: [{ evaluationCriteriaId: 'c-1', score: 80 }],
  }),
  {},
);

const before = buildMyEvaluation({
  eligible: true,
  criteria,
  pea: null,
  scores: [],
});
assert.equal('scores' in before, true);
if ('scores' in before) {
  assert.equal(before.recommendation, null);
  assert.equal(before.comments, null);
  assert.equal(before.scores.length, 2);
  assert.equal(before.scores[0]?.criteriaId, 'c-1');
  assert.equal(before.scores[0]?.criteria, 'Technical approach');
  assert.equal(before.scores[0]?.score, null);
  assert.equal(before.scores[1]?.score, null);
}

const after = buildMyEvaluation({
  eligible: true,
  criteria,
  pea: {
    recommendation: EVALUATION_RECOMMENDATION.DO_NOT_RECOMMEND,
    comments: 'Needs work',
  },
  scores: [
    { evaluationCriteriaId: 'c-1', score: 80 },
    { evaluationCriteriaId: 'c-2', score: 40 },
  ],
});
assert.equal('scores' in after, true);
if ('scores' in after) {
  assert.equal(after.recommendation, EVALUATION_RECOMMENDATION.DO_NOT_RECOMMEND);
  assert.equal(after.comments, 'Needs work');
  assert.equal(after.scores[0]?.score, 80);
  assert.equal(after.scores[0]?.weight, 50);
  assert.equal(after.scores[0]?.maximumScore, 100);
  assert.equal(after.scores[1]?.score, 40);
  assert.equal(after.scores[1]?.description, null);
}

assert.equal(isSingleLevelEvalWorkflow([{ id: 'sa-final', isFinalApprover: true }]), true);
assert.equal(
  isSingleLevelEvalWorkflow([
    { id: 'sa-l1', isFinalApprover: false },
    { id: 'sa-final', isFinalApprover: true },
  ]),
  false,
);

assert.equal(
  isSubmittedEvaluationPea({
    evaluatorID: 'user-1',
    status: EVALUATION_APPROVAL_STATUS.COMPLETED,
  }),
  true,
);
assert.equal(
  isSubmittedEvaluationPea({ evaluatorID: null, status: EVALUATION_APPROVAL_STATUS.COMPLETED }),
  false,
);

const multiEvalApprovals = [
  { id: 'sa-l1', isFinalApprover: false },
  { id: 'sa-final', isFinalApprover: true },
];

const l1SubmittedPea: ProposalPeaRow = {
  id: 'pea-l1',
  submissionApprovalId: 'sa-l1',
  evaluatorID: 'alice',
  status: EVALUATION_APPROVAL_STATUS.COMPLETED,
  recommendation: EVALUATION_RECOMMENDATION.RECOMMEND,
  comments: 'Good',
  proposalEvaluationScores: [{ evaluationCriteriaId: 'c-1', score: 80 }],
  levelOrder: 1,
  evaluatorLabel: 'Tech Lead',
  evaluatorName: null,
  isFinalApprover: false,
};

const l2PendingPea: ProposalPeaRow = {
  id: 'pea-l2',
  submissionApprovalId: 'sa-l2',
  evaluatorID: null,
  status: EVALUATION_APPROVAL_STATUS.PENDING,
  recommendation: null,
  comments: null,
  proposalEvaluationScores: [],
  levelOrder: 2,
  evaluatorLabel: 'Legal',
  evaluatorName: null,
  isFinalApprover: false,
};

const resolveBase = {
  rfpStatus: RFP_STATUS.UNDER_EVALUATION,
  evalApprovals: [
    { id: 'sa-l1', isFinalApprover: false },
    { id: 'sa-l2', isFinalApprover: false },
    { id: 'sa-final', isFinalApprover: true },
  ],
  criteria,
  peaRows: [l1SubmittedPea, l2PendingPea],
};

const l1NotSubmitted = resolveProposalEvaluationDetail({
  ...resolveBase,
  tabType: RFP_DETAIL_TAB_TYPES.APPROVE_LIST,
  pendingEval: { id: 'sa-l1', isFinalApprover: false },
  actorInPendingBucket: true,
  actorProfileId: 'alice',
  peaRows: [
    {
      ...l1SubmittedPea,
      evaluatorID: null,
      status: EVALUATION_APPROVAL_STATUS.PENDING,
      recommendation: null,
      comments: null,
      proposalEvaluationScores: [],
    },
  ],
});
assert.equal('scores' in l1NotSubmitted.myEvaluation, true);
if ('scores' in l1NotSubmitted.myEvaluation) {
  assert.equal(l1NotSubmitted.myEvaluation.scores[0]?.score, null);
}
assert.deepEqual(l1NotSubmitted.evaluationSummary, []);

const l1SubmittedMyApprovals = resolveProposalEvaluationDetail({
  ...resolveBase,
  tabType: RFP_DETAIL_TAB_TYPES.APPROVE_LIST,
  pendingEval: { id: 'sa-l1', isFinalApprover: false },
  actorInPendingBucket: true,
  actorProfileId: 'alice',
  peaRows: [l1SubmittedPea],
});
assert.equal('scores' in l1SubmittedMyApprovals.myEvaluation, true);
if ('scores' in l1SubmittedMyApprovals.myEvaluation) {
  assert.equal(l1SubmittedMyApprovals.myEvaluation.recommendation, EVALUATION_RECOMMENDATION.RECOMMEND);
  assert.equal(l1SubmittedMyApprovals.myEvaluation.scores[0]?.score, 80);
}
assert.deepEqual(l1SubmittedMyApprovals.evaluationSummary, []);

const l1SubmittedOtherTab = resolveProposalEvaluationDetail({
  ...resolveBase,
  tabType: RFP_DETAIL_TAB_TYPES.MY_REQUEST,
  pendingEval: { id: 'sa-l2', isFinalApprover: false },
  actorInPendingBucket: false,
  actorProfileId: 'requestor',
  peaRows: [l1SubmittedPea, l2PendingPea],
});
assert.deepEqual(l1SubmittedOtherTab.myEvaluation, {});
assert.equal(l1SubmittedOtherTab.evaluationSummary.length, 1);
assert.equal(l1SubmittedOtherTab.evaluationSummary[0]?.evaluatorLabel, 'Tech Lead');
assert.equal(l1SubmittedOtherTab.evaluationSummary[0]?.proposalStatus, EVALUATION_APPROVAL_STATUS.COMPLETED);

const finalApprover = resolveProposalEvaluationDetail({
  ...resolveBase,
  tabType: RFP_DETAIL_TAB_TYPES.APPROVE_LIST,
  pendingEval: { id: 'sa-final', isFinalApprover: true },
  actorInPendingBucket: true,
  actorProfileId: 'carol',
  peaRows: [l1SubmittedPea],
});
assert.deepEqual(finalApprover.myEvaluation, {});
assert.equal(finalApprover.evaluationSummary.length, 1);

const singleLevel = resolveProposalEvaluationDetail({
  tabType: RFP_DETAIL_TAB_TYPES.APPROVE_LIST,
  rfpStatus: RFP_STATUS.UNDER_EVALUATION,
  evalApprovals: [{ id: 'sa-final', isFinalApprover: true }],
  pendingEval: { id: 'sa-final', isFinalApprover: true },
  actorInPendingBucket: true,
  actorProfileId: 'carol',
  criteria,
  peaRows: [],
});
assert.deepEqual(singleLevel.myEvaluation, {});
assert.deepEqual(singleLevel.evaluationSummary, []);

const l2FreshForAlice = resolveProposalEvaluationDetail({
  ...resolveBase,
  tabType: RFP_DETAIL_TAB_TYPES.APPROVE_LIST,
  pendingEval: { id: 'sa-l2', isFinalApprover: false },
  actorInPendingBucket: true,
  actorProfileId: 'alice',
  peaRows: [l1SubmittedPea, l2PendingPea],
});
assert.equal('scores' in l2FreshForAlice.myEvaluation, true);
if ('scores' in l2FreshForAlice.myEvaluation) {
  assert.equal(l2FreshForAlice.myEvaluation.scores[0]?.score, null);
}
assert.deepEqual(l2FreshForAlice.evaluationSummary, []);

const finalSubmittedPea: ProposalPeaRow = {
  id: 'pea-final',
  submissionApprovalId: 'sa-final',
  evaluatorID: 'carol',
  status: EVALUATION_APPROVAL_STATUS.SELECTED,
  recommendation: EVALUATION_RECOMMENDATION.RECOMMEND,
  comments: 'Award',
  proposalEvaluationScores: [{ evaluationCriteriaId: 'c-1', score: 90 }],
  levelOrder: 3,
  evaluatorLabel: 'Final Approver',
  evaluatorName: 'Carol Final',
  isFinalApprover: true,
};

const awardedMultiLevel = resolveProposalEvaluationDetail({
  tabType: RFP_DETAIL_TAB_TYPES.APPROVED_LIST,
  rfpStatus: RFP_STATUS.AWARDED,
  evalApprovals: multiEvalApprovals,
  pendingEval: null,
  actorInPendingBucket: false,
  actorProfileId: 'viewer',
  criteria,
  peaRows: [l1SubmittedPea, finalSubmittedPea],
});
assert.deepEqual(awardedMultiLevel.myEvaluation, {});
assert.equal(awardedMultiLevel.evaluationSummary.length, 2);
assert.equal(awardedMultiLevel.evaluationSummary[0]?.evaluatorLabel, 'Tech Lead');
assert.equal(awardedMultiLevel.evaluationSummary[1]?.evaluatorLabel, 'Final Approver');
assert.equal(awardedMultiLevel.evaluationSummary[1]?.proposalStatus, EVALUATION_APPROVAL_STATUS.SELECTED);

const awardedSingleLevel = resolveProposalEvaluationDetail({
  tabType: RFP_DETAIL_TAB_TYPES.APPROVED_LIST,
  rfpStatus: RFP_STATUS.AWARDED,
  evalApprovals: [{ id: 'sa-final', isFinalApprover: true }],
  pendingEval: null,
  actorInPendingBucket: false,
  actorProfileId: 'carol',
  criteria,
  peaRows: [finalSubmittedPea],
});
assert.deepEqual(awardedSingleLevel.myEvaluation, {});
assert.equal(awardedSingleLevel.evaluationSummary.length, 1);
assert.equal(awardedSingleLevel.evaluationSummary[0]?.evaluatorLabel, 'Final Approver');

const finalRejectedPea: ProposalPeaRow = {
  ...finalSubmittedPea,
  id: 'pea-final-rejected',
  status: EVALUATION_APPROVAL_STATUS.REJECTED,
  recommendation: null,
  comments: null,
  evaluatorID: 'carol',
};

const awardedRejected = resolveProposalEvaluationDetail({
  tabType: RFP_DETAIL_TAB_TYPES.APPROVED_LIST,
  rfpStatus: RFP_STATUS.AWARDED,
  evalApprovals: multiEvalApprovals,
  pendingEval: null,
  actorInPendingBucket: false,
  actorProfileId: 'viewer',
  criteria,
  peaRows: [l1SubmittedPea, finalRejectedPea],
});
assert.equal(awardedRejected.evaluationSummary.length, 2);
assert.equal(awardedRejected.evaluationSummary[1]?.proposalStatus, EVALUATION_APPROVAL_STATUS.REJECTED);
assert.equal(awardedRejected.evaluationSummary[1]?.comments, null);

console.log('my-evaluation.check.ts: ok');
