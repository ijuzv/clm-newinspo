/**
 * Run: pnpm exec tsx apps/client-api/src/app/rfp/detail/evaluation-comparison.check.ts
 */
import assert from 'node:assert/strict';
import {
  EVALUATION_APPROVAL_STATUS,
  EVALUATION_RECOMMENDATION,
  PROPOSAL_STATUS,
} from '../../proposal-evaluation/proposal-evaluation.constants.js';
import {
  buildEvaluationComparisonProposals,
  deriveEvalCellStatus,
  deriveFinalStatusSuggestion,
  EVAL_COMPARISON_CELL_STATUS,
  EVAL_COMPARISON_FINAL_STATUS,
  type EvalComparisonPeaRow,
} from './evaluation-comparison.js';

assert.equal(deriveFinalStatusSuggestion([]), EVAL_COMPARISON_FINAL_STATUS.PENDING);
assert.equal(
  deriveFinalStatusSuggestion([null, null]),
  EVAL_COMPARISON_FINAL_STATUS.PENDING,
);
assert.equal(
  deriveFinalStatusSuggestion([
    EVALUATION_RECOMMENDATION.RECOMMEND,
    EVALUATION_RECOMMENDATION.RECOMMEND,
    EVALUATION_RECOMMENDATION.DO_NOT_RECOMMEND,
  ]),
  EVAL_COMPARISON_FINAL_STATUS.RECOMMENDED,
);
assert.equal(
  deriveFinalStatusSuggestion([
    EVALUATION_RECOMMENDATION.RECOMMEND,
    EVALUATION_RECOMMENDATION.DO_NOT_RECOMMEND,
  ]),
  EVAL_COMPARISON_FINAL_STATUS.PENDING,
);
assert.equal(
  deriveFinalStatusSuggestion([
    EVALUATION_RECOMMENDATION.DO_NOT_RECOMMEND,
    EVALUATION_RECOMMENDATION.DO_NOT_RECOMMEND,
    EVALUATION_RECOMMENDATION.RECOMMEND,
  ]),
  EVAL_COMPARISON_FINAL_STATUS.DO_NOT_RECOMMEND,
);
assert.equal(
  deriveFinalStatusSuggestion([
    EVALUATION_RECOMMENDATION.RECOMMEND_WITH_CONDITIONS,
    EVALUATION_RECOMMENDATION.RECOMMEND,
  ]),
  EVAL_COMPARISON_FINAL_STATUS.RECOMMENDED,
);

assert.equal(
  deriveEvalCellStatus(
    {
      recommendation: EVALUATION_RECOMMENDATION.RECOMMEND,
      status: EVALUATION_APPROVAL_STATUS.COMPLETED,
      submissionApprovalId: 'sa-1',
    },
    null,
  ),
  EVAL_COMPARISON_CELL_STATUS.RECOMMEND,
);
assert.equal(
  deriveEvalCellStatus(
    {
      recommendation: null,
      status: EVALUATION_APPROVAL_STATUS.SKIPPED,
      submissionApprovalId: 'sa-1',
    },
    null,
  ),
  EVAL_COMPARISON_CELL_STATUS.SKIPPED,
);
assert.equal(
  deriveEvalCellStatus(
    {
      recommendation: null,
      status: EVALUATION_APPROVAL_STATUS.PENDING,
      submissionApprovalId: 'sa-pending',
    },
    'sa-pending',
  ),
  EVAL_COMPARISON_CELL_STATUS.PENDING,
);
assert.equal(
  deriveEvalCellStatus(
    {
      recommendation: null,
      status: EVALUATION_APPROVAL_STATUS.UPCOMING,
      submissionApprovalId: 'sa-later',
    },
    'sa-pending',
  ),
  EVAL_COMPARISON_CELL_STATUS.WAITING,
);

const peaL1: EvalComparisonPeaRow = {
  id: 'pea-1',
  proposalSubmissionId: 'prop-1',
  submissionApprovalId: 'sa-1',
  evaluatorID: 'u1',
  status: EVALUATION_APPROVAL_STATUS.COMPLETED,
  recommendation: EVALUATION_RECOMMENDATION.RECOMMEND,
  comments: null,
  proposalEvaluationScores: [{ score: 80, weight: 100 }],
  levelOrder: 1,
  evaluatorLabel: 'Department Manager',
  evaluatorName: 'Alice',
  isFinalApprover: false,
};

const peaFinal: EvalComparisonPeaRow = {
  id: 'pea-final',
  proposalSubmissionId: 'prop-1',
  submissionApprovalId: 'sa-final',
  evaluatorID: null,
  status: EVALUATION_APPROVAL_STATUS.PENDING,
  recommendation: null,
  comments: null,
  proposalEvaluationScores: [],
  levelOrder: 2,
  evaluatorLabel: 'Final',
  evaluatorName: null,
  isFinalApprover: true,
};

const multi = buildEvaluationComparisonProposals({
  proposals: [
    {
      id: 'prop-1',
      vendorId: 'v-1',
      vendorName: 'BOC',
      status: PROPOSAL_STATUS.UNDER_REVIEW,
      proposalAmount: '3200',
      currency: 'USD',
    },
    {
      id: 'prop-skip',
      vendorId: 'v-2',
      vendorName: 'Skip',
      status: PROPOSAL_STATUS.WITHDRAWN,
      proposalAmount: '0',
      currency: 'USD',
    },
  ],
  peaRows: [peaL1, peaFinal],
  pendingNonFinalApprovalId: null,
});
assert.equal(multi.length, 1);
assert.equal(multi[0]?.evaluations.length, 1);
assert.equal(multi[0]?.evaluations[0]?.evaluatorLabel, 'Department Manager');
assert.equal(multi[0]?.finalStatus, EVAL_COMPARISON_FINAL_STATUS.RECOMMENDED);
assert.equal(multi[0]?.score, 80);

const singleLevel = buildEvaluationComparisonProposals({
  proposals: [
    {
      id: 'prop-1',
      vendorId: 'v-1',
      vendorName: 'BOC',
      status: PROPOSAL_STATUS.UNDER_REVIEW,
      proposalAmount: '3200',
      currency: 'USD',
    },
  ],
  peaRows: [peaFinal],
  pendingNonFinalApprovalId: null,
});
assert.equal(singleLevel[0]?.evaluations.length, 0);
assert.equal(singleLevel[0]?.finalStatus, EVAL_COMPARISON_FINAL_STATUS.PENDING);
assert.equal(singleLevel[0]?.score, null);

console.log('evaluation-comparison.check.ts: ok');
