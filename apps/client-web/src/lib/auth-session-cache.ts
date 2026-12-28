/** Under Better Auth cookieCache maxAge (60s). */
export const SESSION_TTL_MS = 30_000;

export type SessionCacheEntry<T> = { at: number; data: T };

export function isSessionCacheFresh<T>(
  cached: SessionCacheEntry<T> | null,
  now = Date.now(),
  ttlMs = SESSION_TTL_MS,
): cached is SessionCacheEntry<T> {
  return cached != null && now - cached.at < ttlMs;
}
