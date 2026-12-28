/** Merge defaults with comma-separated AUTH_TRUSTED_ORIGINS from env. */
export function getTrustedOrigins(defaults: string[]): string[] {
  const extra =
    process.env.AUTH_TRUSTED_ORIGINS?.split(',')
      .map((s) => s.trim())
      .filter(Boolean) ?? [];
  return [...new Set([...defaults, ...extra])];
}
