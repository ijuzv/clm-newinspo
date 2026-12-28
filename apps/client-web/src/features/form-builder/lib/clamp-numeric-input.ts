/**
 * Cap a typed numeric/phone string to at most `maxDigits` digit characters.
 * Non-digit chars (decimal, spaces, punctuation) are kept; empty input is left alone.
 * ponytail: digit count only — value ceilings (e.g. percentage ≤ 100) stay in the field renderer.
 */
export function clampNumericInput(raw: string, maxDigits?: number): string {
  if (maxDigits == null || !Number.isFinite(maxDigits)) return raw;
  const limit = Math.trunc(maxDigits);
  if (limit < 0) return raw;

  let digits = 0;
  let out = '';
  for (const ch of raw) {
    if (ch >= '0' && ch <= '9') {
      if (digits >= limit) continue;
      digits += 1;
    }
    out += ch;
  }
  return out;
}

/**
 * Cap a typed numeric string at a numeric `max` value.
 * Leaves empty / in-progress decimals alone.
 */
export function clampNumericValue(raw: string, max?: number): string {
  if (max == null || !Number.isFinite(max)) return raw;
  const trimmed = raw.trim();
  if (trimmed === '' || trimmed === '.' || trimmed.endsWith('.')) return raw;
  const n = Number(trimmed);
  if (!Number.isFinite(n)) return raw;
  return n > max ? String(max) : raw;
}
