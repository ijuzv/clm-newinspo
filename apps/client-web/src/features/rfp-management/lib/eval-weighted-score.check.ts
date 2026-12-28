/**
 * Run: pnpm exec tsx apps/client-web/src/features/rfp-management/lib/eval-weighted-score.check.ts
 */
import assert from 'node:assert/strict';
import { totalWeightedScore, weightedScore } from './eval-weighted-score.js';

assert.equal(weightedScore(90, 30), 27);
assert.equal(weightedScore(95, 15), 14.25);
assert.equal(weightedScore(null, 30), null);
assert.equal(
  totalWeightedScore({ a: 90, b: 80, c: 75, d: 95, e: 85 }, [
    { id: 'a', weight: 30 },
    { id: 'b', weight: 25 },
    { id: 'c', weight: 20 },
    { id: 'd', weight: 15 },
    { id: 'e', weight: 10 },
  ]),
  84.75,
);

console.log('eval-weighted-score.check: ok');
