/**
 * Run: pnpm exec tsx apps/admin-web/src/features/guides/reorder-by-id.check.ts
 */
import assert from 'node:assert/strict';
import { reorderById } from './reorder-by-id.js';

const items = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
assert.deepEqual(
  reorderById(items, 'a', 'c')?.map((i) => i.id),
  ['b', 'c', 'a'],
);
assert.equal(reorderById(items, 'a', 'a'), null);
assert.equal(reorderById(items, 'x', 'a'), null);
assert.deepEqual(items.map((i) => i.id), ['a', 'b', 'c']);

console.log('reorder-by-id.check: ok');
