/**
 * Self-check: uniqueIds-style set logic for manager sync.
 * Run: npx tsx apps/client-api/src/app/common/sync-reporting-manager-assignments.check.ts
 */
import assert from 'node:assert/strict';

function uniqueIds(ids: Array<string | null | undefined>): Set<string> {
  const out = new Set<string>();
  for (const id of ids) {
    if (id) out.add(id);
  }
  return out;
}

const previous = uniqueIds(['a', 'b', null]);
const next = uniqueIds(['b', 'c']);
const removed = [...previous].filter((id) => !next.has(id));
const added = [...next].filter((id) => !previous.has(id));

assert.deepEqual(removed.sort(), ['a']);
assert.deepEqual(added.sort(), ['c']);
console.log('sync-reporting-manager-assignments.check: ok');
