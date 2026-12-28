/**
 * SPA session helpers — same shape as Better Auth TanStack Start `getSession` /
 * `ensureSession`, but auth runs on the NestJS API (static S3 deploy).
 * @see https://better-auth.com/docs/integrations/tanstack
 */
import { redirect } from '@tanstack/react-router';
import { authClient } from './auth-client.js';
import {
  isSessionCacheFresh,
  type SessionCacheEntry,
} from './auth-session-cache.js';

type SessionData = Awaited<ReturnType<typeof authClient.getSession>>['data'];

let cached: SessionCacheEntry<SessionData> | null = null;
let inflight: Promise<SessionData> | null = null;

/** Drop in-memory session so the next getSession() hits the API. */
export function clearSessionCache() {
  console.info('[auth-session] cache cleared');
  cached = null;
  inflight = null;
}

export async function getSession() {
  if (isSessionCacheFresh(cached)) {
    console.info('[auth-session] from cache', {
      hasSession: Boolean(cached.data?.session),
    });
    return cached.data;
  }
  if (inflight) {
    console.info('[auth-session] from inflight request');
    return inflight;
  }

  inflight = (async () => {
    try {
      const { data } = await authClient.getSession();
      // Do not cache signed-out: /sign-in beforeLoad would block login for 30s.
      const stored = Boolean(data?.session);
      cached = stored ? { at: Date.now(), data } : null;
      console.info('[auth-session] from network', {
        hasSession: stored,
        cached: stored,
      });
      return data;
    } catch {
      // ponytail: API down or no cookie → treat as signed out (redirect to sign-in)
      cached = null;
      console.info('[auth-session] from network (error → signed out)');
      return null;
    } finally {
      inflight = null;
    }
  })();

  return inflight;
}

export async function ensureSession() {
  const session = await getSession();
  if (!session?.session) {
    throw new Error('Unauthorized');
  }
  return session;
}

export async function requireSession(redirectTo = '/sign-in') {
  const session = await getSession();
  if (!session?.session) {
    throw redirect({ to: redirectTo });
  }
  return session;
}
