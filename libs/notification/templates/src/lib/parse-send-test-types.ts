/** `all`, one code, or a comma-separated list. Unknown codes throw via `onUnknown`. */
export function parseSendTestTypes(
  raw: string,
  allowed: readonly string[],
  onUnknown: (codes: string[]) => never,
): string[] {
  const parts = raw
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length === 0) {
    onUnknown([]);
  }
  if (parts.length === 1 && parts[0]!.toLowerCase() === 'all') {
    return [...allowed];
  }
  const unknown = parts.filter((code) => !allowed.includes(code));
  if (unknown.length) onUnknown(unknown);
  return [...new Set(parts)];
}
