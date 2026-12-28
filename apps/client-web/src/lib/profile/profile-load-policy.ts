/** Soft TTL for GET /profile; not persisted across reloads. */
export const PROFILE_TTL_MS = 60_000;

export function shouldSkipProfileFetch(input: {
  status: string;
  loadedAt: number;
  force?: boolean;
  now?: number;
  ttlMs?: number;
}): boolean {
  if (input.status === 'loading') return true;
  if (input.force) return false;
  if (input.status !== 'ready') return false;
  if (!(input.loadedAt > 0)) return false;
  const now = input.now ?? Date.now();
  const ttl = input.ttlMs ?? PROFILE_TTL_MS;
  return now - input.loadedAt < ttl;
}
