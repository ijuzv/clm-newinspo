/**
 * Run: pnpm exec tsx apps/client-api/src/app/proposal-assessment/ai-scorecard.check.ts
 */
import assert from 'node:assert/strict';
import {
  asBenefits,
  buildScorecard,
  toAiReport,
  totalWeightedPoints,
  weightedPoints,
} from './ai-scorecard.js';

assert.equal(weightedPoints(80, 25), 20);
assert.equal(weightedPoints(null, 25), null);
assert.equal(
  buildScorecard([], [{ evaluationCriteriaId: 'c1', suggestedScore: 90, explanation: null, evidence: [] }]),
  null,
);

const card = buildScorecard(
  [
    { id: 'c1', name: 'Technical', weight: 60 },
    { id: 'c2', name: 'Price', weight: 40 },
  ],
  [
    {
      evaluationCriteriaId: 'c1',
      suggestedScore: 80,
      explanation: 'Covers the scope',
      evidence: [],
    },
    {
      evaluationCriteriaId: 'c2',
      suggestedScore: 50,
      explanation: 'Partial pricing',
      evidence: [],
    },
  ],
);

assert.equal(card?.rows.length, 2);
assert.equal(card?.rows[0]?.weightedPoints, 48);
assert.equal(card?.rows[1]?.weightedPoints, 20);
assert.equal(card?.total, 68);
assert.equal(
  totalWeightedPoints([{ weightedPoints: null }]),
  null,
);

const report = toAiReport(
  { status: 'ready' },
  [],
  [{ id: 'c1', name: 'Technical', weight: 60 }],
  [
    {
      evaluationCriteriaId: 'c1',
      suggestedScore: 80,
      explanation: 'Covers the scope.',
      evidence: [],
    },
  ],
  asBenefits([
    { text: ' Includes phone support. ', evidence: [] },
    { text: '   ' },
    null,
  ]),
);
assert.equal(report?.scorecard?.total, 48);
assert.equal(report?.additionalBenefits.length, 1);
assert.equal(report?.additionalBenefits[0]?.text, 'Includes phone support.');
assert.equal(
  toAiReport({ status: 'pending' }, [], [], [], [{ text: 'Extra.', evidence: [] }])
    ?.additionalBenefits.length,
  0,
);
