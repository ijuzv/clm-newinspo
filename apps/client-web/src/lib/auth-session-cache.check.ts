/**
 * Smoke: session memory TTL freshness.
 * Run: npx tsx apps/client-web/src/lib/auth-session-cache.check.ts
 */
import assert from 'node:assert/strict';
import {
  SESSION_TTL_MS,
  isSessionCacheFresh,
} from './auth-session-cache.js';

const now = 1_000_000;
assert.equal(isSessionCacheFresh(null, now), false);
assert.equal(
  isSessionCacheFresh({ at: now - 1, data: { ok: true } }, now),
  true,
);
assert.equal(
  isSessionCacheFresh({ at: now - SESSION_TTL_MS, data: { ok: true } }, now),
  false,
);
assert.equal(
  isSessionCacheFresh(
    { at: now - (SESSION_TTL_MS - 1), data: { ok: true } },
    now,
  ),
  true,
);

// Inflight dedupe is in auth-session.ts (module state); TTL gate stays here.
assert.equal(typeof SESSION_TTL_MS, 'number');
console.log('auth-session-cache.check.ts: ok');
