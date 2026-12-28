/** Page-size steps for contract lists (max 50). */
export const CONTRACT_PAGE_SIZE_STEPS = [5, 10, 20, 50] as const;

/**
 * Options up to total, plus the first step above total (if any).
 * e.g. total 17 → [5, 10, 20]
 */
export function pageSizeOptionsForTotal(total: number): number[] {
  const steps = [...CONTRACT_PAGE_SIZE_STEPS];
  if (total <= 0) return [steps[0]];

  const opts = steps.filter((n) => n <= total);
  const next = steps.find((n) => n > total);
  if (next != null) opts.push(next);
  return opts.length > 0 ? opts : [steps[0]];
}

/** Clamp pageSize into the allowed options for the current total. */
export function clampPageSize(pageSize: number, total: number): number {
  // Keep current size while total is unknown (loading / empty) so we don't
  // force the default 10 → 5 before the list resolves.
  if (total <= 0) return pageSize;
  const opts = pageSizeOptionsForTotal(total);
  if (opts.includes(pageSize)) return pageSize;
  const le = [...opts].reverse().find((n) => n <= pageSize);
  return le ?? opts[0];
}
