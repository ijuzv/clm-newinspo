/**
 * Run: pnpm exec tsx apps/client-api/src/app/rfp/detail/evaluation-summary.check.ts
 */
import assert from 'node:assert/strict';
import { EVALUATION_RECOMMENDATION } from '../../proposal-evaluation/proposal-evaluation.constants.js';
import {
  buildEvaluationSummary,
  buildProposalEvaluationSummaryItems,
  findPendingSharedEvalApproval,
  viewerRecommendationAtPending,
  weightedTotalScore,
} from './evaluation-summary.js';

assert.equal(weightedTotalScore([]), null);
assert.equal(
  weightedTotalScore([
    { score: 80, weight: 50 },
    { score: 100, weight: 50 },
  ]),
  90,
);
assert.equal(
  weightedTotalScore([{ score: 87, weight: 100 }]),
  87,
);

const rows = [
  {
    proposalSubmissionId: 'prop-1',
    submissionApprovalId: 'sa-l1',
    evaluatorID: 'viewer-1',
    recommendation: EVALUATION_RECOMMENDATION.RECOMMEND,
    proposalEvaluationScores: [{ score: 80, weight: 100 }],
    evaluatorName: 'Alice Smith',
    isFinalApprover: false,
  },
  {
    proposalSubmissionId: 'prop-1',
    submissionApprovalId: 'sa-l2',
    evaluatorID: 'viewer-2',
    recommendation: EVALUATION_RECOMMENDATION.DO_NOT_RECOMMEND,
    proposalEvaluationScores: [{ score: 60, weight: 100 }],
    evaluatorName: 'Bob Jones',
    isFinalApprover: false,
  },
  {
    proposalSubmissionId: 'prop-1',
    submissionApprovalId: 'sa-final',
    evaluatorID: null,
    recommendation: null,
    proposalEvaluationScores: [],
    evaluatorName: null,
    isFinalApprover: true,
  },
  {
    proposalSubmissionId: 'prop-2',
    submissionApprovalId: 'sa-l1',
    evaluatorID: 'viewer-1',
    recommendation: EVALUATION_RECOMMENDATION.RECOMMEND,
    proposalEvaluationScores: [{ score: 90, weight: 100 }],
    evaluatorName: 'Alice Smith',
    isFinalApprover: false,
  },
];

const mine = viewerRecommendationAtPending({
  rows,
  proposalId: 'prop-1',
  pendingApprovalId: 'sa-l1',
  viewerProfileId: 'viewer-1',
});
assert.equal(mine.recommendation, EVALUATION_RECOMMENDATION.RECOMMEND);
assert.equal(mine.myScore, 80);

const other = viewerRecommendationAtPending({
  rows,
  proposalId: 'prop-1',
  pendingApprovalId: 'sa-l1',
  viewerProfileId: 'viewer-2',
});
assert.equal(other.recommendation, null);
assert.equal(other.myScore, null);

const notSubmitted = viewerRecommendationAtPending({
  rows,
  proposalId: 'prop-1',
  pendingApprovalId: 'sa-final',
  viewerProfileId: 'viewer-1',
});
assert.equal(notSubmitted.recommendation, null);
assert.equal(notSubmitted.myScore, null);

const noPending = viewerRecommendationAtPending({
  rows,
  proposalId: 'prop-1',
  pendingApprovalId: null,
  viewerProfileId: 'viewer-1',
});
assert.equal(noPending.recommendation, null);

const summary = buildEvaluationSummary({
  proposals: [
    { id: 'prop-1', vendorId: 'v1', vendorName: 'Acme' },
    { id: 'prop-2', vendorId: 'v2', vendorName: 'Beta' },
  ],
  rows,
  nonFinalLevelCount: 2,
});
assert.equal(summary.length, 2);
assert.equal(summary[0]!.recommendedCount, 1);
assert.equal(summary[0]!.totalEvaluators, 2);
assert.deepEqual(summary[0]!.evaluatorNames, ['Alice Smith']);
assert.equal(summary[0]!.averageScore, 70);
assert.equal(summary[1]!.recommendedCount, 1);
assert.deepEqual(summary[1]!.evaluatorNames, ['Alice Smith']);
assert.equal(summary[1]!.averageScore, 90);

const emptySummary = buildEvaluationSummary({
  proposals: [{ id: 'prop-x', vendorId: null, vendorName: null }],
  rows: [],
  nonFinalLevelCount: 3,
});
assert.equal(emptySummary[0]!.recommendedCount, 0);
assert.equal(emptySummary[0]!.totalEvaluators, 3);
assert.equal(emptySummary[0]!.averageScore, null);
assert.deepEqual(emptySummary[0]!.evaluatorNames, []);

const pending = findPendingSharedEvalApproval(
  [
    {
      id: 'sa-1',
      isProposalEvaluation: true,
      approvalStatus: 'approved',
      levelOrder: 1,
      isFinalApprover: false,
    },
    {
      id: 'sa-2',
      isProposalEvaluation: true,
      approvalStatus: 'pending',
      levelOrder: 2,
      isFinalApprover: true,
    },
  ],
  'pending',
);
assert.equal(pending?.id, 'sa-2');
assert.equal(pending?.isFinalApprover, true);

const detailRows = [
  {
    id: 'pea-l1',
    submissionApprovalId: 'sa-l1',
    evaluatorID: 'viewer-1',
    status: 'completed',
    recommendation: EVALUATION_RECOMMENDATION.RECOMMEND,
    comments: 'ok',
    proposalEvaluationScores: [{ score: 80, weight: 100 }],
    levelOrder: 1,
    evaluatorLabel: 'Tech Lead',
    evaluatorName: null,
    isFinalApprover: false,
  },
  {
    id: 'pea-l2-open',
    submissionApprovalId: 'sa-l2',
    evaluatorID: null,
    status: 'pending',
    recommendation: null,
    comments: null,
    proposalEvaluationScores: [],
    levelOrder: 2,
    evaluatorLabel: 'Legal',
    evaluatorName: null,
    isFinalApprover: false,
  },
  {
    id: 'pea-final',
    submissionApprovalId: 'sa-final',
    evaluatorID: null,
    status: 'upcoming',
    recommendation: null,
    comments: null,
    proposalEvaluationScores: [],
    levelOrder: 3,
    evaluatorLabel: 'Final',
    evaluatorName: null,
    isFinalApprover: true,
  },
];

const detailSummary = buildProposalEvaluationSummaryItems(detailRows, 'sa-l2');
assert.equal(detailSummary.length, 1);
assert.equal(detailSummary[0]?.evaluationId, 'pea-l1');
assert.equal(detailSummary[0]?.score, 80);

const detailSummaryNone = buildProposalEvaluationSummaryItems(
  detailRows.map((r) =>
    r.submissionApprovalId === 'sa-l1'
      ? { ...r, evaluatorID: null, status: 'pending' }
      : r,
  ),
  'sa-l1',
);
assert.deepEqual(detailSummaryNone, []);

console.log('evaluation-summary.check.ts: ok');
