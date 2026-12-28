/**
 * Smoke: React Query retry skips auth/forbidden.
 * Run: npx tsx apps/client-web/src/lib/query-retry.check.ts
 */
import assert from 'node:assert/strict';
import { shouldRetryQuery } from './query-retry-policy.js';

assert.equal(shouldRetryQuery(0, new Error('Unauthorized')), false);
assert.equal(shouldRetryQuery(0, new Error('Forbidden')), false);
assert.equal(
  shouldRetryQuery(0, new Error('Authentication required.')),
  false,
);
assert.equal(shouldRetryQuery(0, new Error('Request failed (401)')), false);
assert.equal(shouldRetryQuery(0, new Error('Request failed (403)')), false);
assert.equal(shouldRetryQuery(0, new Error('Internal server error')), true);
assert.equal(shouldRetryQuery(1, new Error('Internal server error')), false);

console.log('query-retry.check.ts: ok');
