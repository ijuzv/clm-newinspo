/** Prefer an explicit default; else the sole active row; else null. */
export function pickDefaultOrSoleActive<T extends { isDefault: boolean }>(
  actives: T[],
): T | null {
  const preferred = actives.find((row) => row.isDefault);
  if (preferred) return preferred;
  if (actives.length === 1) return actives[0] ?? null;
  return null;
}
