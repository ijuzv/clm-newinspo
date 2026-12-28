/**
 * ponytail: label mapping for activity history statuses.
 * Run: npx tsx apps/client-api/src/app/form-detail/mappers/activity-history.mapper.check.ts
 */
import assert from 'node:assert/strict';
import { mapActivityHistoryLabel } from './activity-history.mapper.js';

assert.equal(mapActivityHistoryLabel('initiated'), 'Initiated');
assert.equal(mapActivityHistoryLabel('referback'), 'Refer back');
assert.equal(mapActivityHistoryLabel('refer_back'), 'Refer back');
assert.equal(mapActivityHistoryLabel('rejected'), 'Rejected');
assert.equal(mapActivityHistoryLabel('reject'), 'Rejected'); // legacy
assert.equal(mapActivityHistoryLabel('approved'), 'Approved');
assert.equal(mapActivityHistoryLabel('executed'), 'Executed');

console.log('activity-history.mapper.check.ts: ok');
