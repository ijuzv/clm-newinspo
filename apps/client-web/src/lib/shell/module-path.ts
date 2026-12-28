import { normalizeCode } from '../profile/paths.js';

/**
 * Resolve SPA path for a module from DB `pageUrl`, with code-based fallback.
 */
export function resolveModulePath(
  pageUrl: string | null | undefined,
  code: string,
): string {
  const fromDb = pageUrl?.trim();
  if (fromDb) {
    const path = fromDb.startsWith('/') ? fromDb : `/${fromDb}`;
    // DB seed uses singular `/investment`; SPA routes are `/investments`
    if (path === '/investment') return '/investments';
    return path;
  }
  const key = normalizeCode(code);
  if (key === 'home' || key === 'dashboard')
    return key === 'home' ? '/' : '/dashboard';
  return `/${key}`;
}
