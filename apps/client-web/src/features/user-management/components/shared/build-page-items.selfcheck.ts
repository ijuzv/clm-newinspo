import assert from 'node:assert/strict';
import { buildPageItems } from './build-page-items.js';

assert.deepEqual(buildPageItems(1, 5), [1, 2, 3, 4, 5]);
assert.deepEqual(buildPageItems(1, 20), [1, 2, 'ellipsis', 20]);
assert.deepEqual(buildPageItems(10, 20), [
  1,
  'ellipsis',
  9,
  10,
  11,
  'ellipsis',
  20,
]);
assert.deepEqual(buildPageItems(20, 20), [1, 'ellipsis', 19, 20]);
assert.deepEqual(buildPageItems(0, 3), [1, 2, 3]);
assert.deepEqual(buildPageItems(99, 3), [1, 2, 3]);

console.log('build-page-items: ok');
