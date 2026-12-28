/**
 * Smoke: profile soft TTL + force bypass.
 * Run: npx tsx apps/client-web/src/lib/profile/profile-load-policy.check.ts
 */
import assert from 'node:assert/strict';
import {
  PROFILE_TTL_MS,
  shouldSkipProfileFetch,
} from './profile-load-policy.js';

const now = 2_000_000;
const fresh = now - 1;
const stale = now - PROFILE_TTL_MS;

assert.equal(
  shouldSkipProfileFetch({ status: 'loading', loadedAt: fresh, now }),
  true,
);
assert.equal(
  shouldSkipProfileFetch({ status: 'idle', loadedAt: 0, now }),
  false,
);
assert.equal(
  shouldSkipProfileFetch({
    status: 'ready',
    loadedAt: fresh,
    now,
  }),
  true,
  'soft load within TTL skips',
);
assert.equal(
  shouldSkipProfileFetch({
    status: 'ready',
    loadedAt: fresh,
    force: true,
    now,
  }),
  false,
  'force always fetches',
);
assert.equal(
  shouldSkipProfileFetch({
    status: 'ready',
    loadedAt: stale,
    now,
  }),
  false,
  'expired TTL fetches',
);
assert.equal(
  shouldSkipProfileFetch({
    status: 'ready',
    loadedAt: 0,
    now,
  }),
  false,
  'ready without loadedAt fetches (e.g. rehydrate)',
);

console.log('profile-load-policy.check.ts: ok');
