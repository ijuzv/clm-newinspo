/**
 * Run: pnpm exec tsx apps/client-api/src/app/proposal-evaluation/complete-all-recommendation.check.ts
 */
import assert from 'node:assert/strict';
import {
  buildMissingCompleteAllRecommendationMessage,
  isCompleteAllMustDecideStatus,
  isValidCompleteAllRecommendation,
  vendorsMissingCompleteAllDecision,
} from './complete-all-recommendation.js';
import {
  EVALUATION_APPROVAL_STATUS,
  EVALUATION_RECOMMENDATION,
} from './proposal-evaluation.constants.js';

assert.equal(
  isCompleteAllMustDecideStatus(EVALUATION_APPROVAL_STATUS.PENDING),
  true,
);
assert.equal(
  isCompleteAllMustDecideStatus(EVALUATION_APPROVAL_STATUS.UNDER_REVIEW),
  true,
);
assert.equal(
  isCompleteAllMustDecideStatus(EVALUATION_APPROVAL_STATUS.COMPLETED),
  false,
);
assert.equal(
  isCompleteAllMustDecideStatus(EVALUATION_APPROVAL_STATUS.UPCOMING),
  false,
);
assert.equal(
  isCompleteAllMustDecideStatus(EVALUATION_APPROVAL_STATUS.WITHDRAWN),
  false,
);
assert.equal(
  isCompleteAllMustDecideStatus(EVALUATION_APPROVAL_STATUS.SKIPPED),
  false,
);
assert.equal(
  isCompleteAllMustDecideStatus(EVALUATION_APPROVAL_STATUS.SELECTED),
  false,
);
assert.equal(
  isCompleteAllMustDecideStatus(EVALUATION_APPROVAL_STATUS.REJECTED),
  false,
);

assert.equal(
  isValidCompleteAllRecommendation(EVALUATION_RECOMMENDATION.RECOMMEND),
  true,
);
assert.equal(
  isValidCompleteAllRecommendation(EVALUATION_RECOMMENDATION.DO_NOT_RECOMMEND),
  true,
);
assert.equal(
  isValidCompleteAllRecommendation(
    EVALUATION_RECOMMENDATION.RECOMMEND_WITH_CONDITIONS,
  ),
  false,
);
assert.equal(isValidCompleteAllRecommendation(null), false);

// 3 recommend + 2 do not recommend (all pending/under_review already decided) → ok
assert.deepEqual(
  vendorsMissingCompleteAllDecision([
    {
      status: EVALUATION_APPROVAL_STATUS.PENDING,
      recommendation: EVALUATION_RECOMMENDATION.RECOMMEND,
      vendorName: 'A',
    },
    {
      status: EVALUATION_APPROVAL_STATUS.PENDING,
      recommendation: EVALUATION_RECOMMENDATION.RECOMMEND,
      vendorName: 'B',
    },
    {
      status: EVALUATION_APPROVAL_STATUS.PENDING,
      recommendation: EVALUATION_RECOMMENDATION.RECOMMEND,
      vendorName: 'C',
    },
    {
      status: EVALUATION_APPROVAL_STATUS.UNDER_REVIEW,
      recommendation: EVALUATION_RECOMMENDATION.DO_NOT_RECOMMEND,
      vendorName: 'D',
    },
    {
      status: EVALUATION_APPROVAL_STATUS.UNDER_REVIEW,
      recommendation: EVALUATION_RECOMMENDATION.DO_NOT_RECOMMEND,
      vendorName: 'E',
    },
  ]),
  [],
);

// Clarification under_review with decision → ok; without → missing
assert.deepEqual(
  vendorsMissingCompleteAllDecision([
    {
      status: EVALUATION_APPROVAL_STATUS.COMPLETED,
      recommendation: EVALUATION_RECOMMENDATION.RECOMMEND,
      vendorName: 'A',
    },
    {
      status: EVALUATION_APPROVAL_STATUS.COMPLETED,
      recommendation: EVALUATION_RECOMMENDATION.DO_NOT_RECOMMEND,
      vendorName: 'B',
    },
    {
      status: EVALUATION_APPROVAL_STATUS.UNDER_REVIEW,
      recommendation: EVALUATION_RECOMMENDATION.RECOMMEND,
      vendorName: 'C',
    },
  ]),
  [],
);
assert.deepEqual(
  vendorsMissingCompleteAllDecision([
    {
      status: EVALUATION_APPROVAL_STATUS.COMPLETED,
      recommendation: EVALUATION_RECOMMENDATION.RECOMMEND,
      vendorName: 'A',
    },
    {
      status: EVALUATION_APPROVAL_STATUS.UNDER_REVIEW,
      recommendation: null,
      vendorName: 'Clar Vendor',
    },
  ]),
  ['Clar Vendor'],
);

// Pending with no action → missing; withdrawn/upcoming/completed ignored
assert.deepEqual(
  vendorsMissingCompleteAllDecision([
    {
      status: EVALUATION_APPROVAL_STATUS.COMPLETED,
      recommendation: EVALUATION_RECOMMENDATION.RECOMMEND,
      vendorName: 'A',
    },
    {
      status: EVALUATION_APPROVAL_STATUS.PENDING,
      recommendation: null,
      vendorName: 'Acme',
    },
    {
      status: EVALUATION_APPROVAL_STATUS.WITHDRAWN,
      recommendation: null,
      vendorName: 'Gone',
    },
    {
      status: EVALUATION_APPROVAL_STATUS.UPCOMING,
      recommendation: null,
      vendorName: 'Next Level',
    },
  ]),
  ['Acme'],
);

assert.equal(
  buildMissingCompleteAllRecommendationMessage(['Acme']),
  'Acme still has not performed recommend or do not recommend.',
);
assert.equal(
  buildMissingCompleteAllRecommendationMessage(['Acme', 'Beta']),
  'Acme, Beta still have not performed recommend or do not recommend.',
);

console.log('complete-all-recommendation.check.ts: ok');
