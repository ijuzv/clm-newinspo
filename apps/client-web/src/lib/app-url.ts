const configuredOrigin = import.meta.env.VITE_APP_URL?.replace(/\/$/, '');

/** SPA origin for OAuth redirects (must be absolute — not the API host). */
export function appOrigin(): string {
  if (configuredOrigin) return configuredOrigin;
  if (typeof window !== 'undefined') return window.location.origin;
  return 'http://localhost:4200';
}

/** Build an absolute app URL for Better Auth callbackURL / errorCallbackURL. */
export function appUrl(path: string): string {
  if (path.startsWith('http://') || path.startsWith('https://')) return path;
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${appOrigin()}${normalized}`;
}
