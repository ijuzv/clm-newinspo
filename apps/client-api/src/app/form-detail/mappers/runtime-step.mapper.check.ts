/**
 * Run: npx tsx apps/client-api/src/app/form-detail/mappers/runtime-step.mapper.check.ts
 */
import assert from 'node:assert/strict';
import { buildRuntimeStepIndexByApprovalId } from './runtime-step.mapper.js';

const map = buildRuntimeStepIndexByApprovalId([
  { id: 'a1' },
  { id: 'a2' },
  { id: 'a3' },
]);
assert.equal(map.get('a1'), 1);
assert.equal(map.get('a2'), 2);
assert.equal(map.get('a3'), 3);
assert.equal(map.size, 3);

console.log('runtime-step.mapper.check: ok');
