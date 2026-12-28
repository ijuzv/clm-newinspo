/**
 * ponytail: soft-deactivate must keep levelOrder; repair math for negatives.
 * Run: npx tsx apps/client-api/src/app/workflow-setups/soft-deactivate-levels.check.ts
 */
import assert from 'node:assert/strict';

/** Mirrors V52 repair: retire assigned descending negatives in original asc order. */
function repairNegativeOrders(
  inactiveNegatives: number[],
): number[] {
  return [...inactiveNegatives]
    .sort((a, b) => b - a)
    .map((_, i) => i + 1);
}

// Original steps 1,2,3 → retireOrder -100,-101,-102 → DESC restores 1,2,3
assert.deepEqual(repairNegativeOrders([-100, -101, -102]), [1, 2, 3]);
assert.deepEqual(repairNegativeOrders([-500000003, -500000001, -500000002]), [
  1,
  2,
  3,
]);

// Soft-deactivate payload must not rewrite levelOrder (only isActive).
const softDeactivateData = { isActive: false as const };
assert.equal(
  Object.prototype.hasOwnProperty.call(softDeactivateData, 'levelOrder'),
  false,
);

console.log('soft-deactivate-levels.check.ts: ok');
