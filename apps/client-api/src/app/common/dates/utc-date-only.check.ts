/**
 * ponytail: shared UTC date-only helpers.
 * Run: npx tsx apps/client-api/src/app/common/dates/utc-date-only.check.ts
 */
import assert from 'node:assert/strict';
import {
  dateOnlyIso,
  parseUtcDateOnly,
  toUtcDateOnly,
} from './utc-date-only.js';

const d = new Date('2026-08-14T15:30:00.000Z');
assert.equal(toUtcDateOnly(d).toISOString(), '2026-08-14T00:00:00.000Z');
assert.equal(dateOnlyIso(d), '2026-08-14');
assert.equal(parseUtcDateOnly('2026-08-14')?.toISOString(), '2026-08-14T00:00:00.000Z');
assert.equal(parseUtcDateOnly('bad'), null);

console.log('utc-date-only.check.ts: ok');
