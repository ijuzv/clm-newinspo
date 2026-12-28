export const DEFAULT_PRIMARY_COLOR = '#4f46e5';
export const DEFAULT_SECONDARY_COLOR = '#3200b4';

const HEX6 = /^#?[0-9a-fA-F]{6}$/;
const HEX3 = /^#?[0-9a-fA-F]{3}$/;

/** Normalize `#rgb` / `#rrggbb` to lowercase `#rrggbb`. */
export function normalizeHexColor(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const value = raw.trim();
  if (HEX6.test(value)) {
    const hex = value.startsWith('#') ? value.slice(1) : value;
    return `#${hex.toLowerCase()}`;
  }
  if (HEX3.test(value)) {
    const hex = value.startsWith('#') ? value.slice(1) : value;
    return `#${hex
      .split('')
      .map((ch) => `${ch}${ch}`)
      .join('')
      .toLowerCase()}`;
  }
  return null;
}

export function resolveBrandColor(
  raw: string | null | undefined,
  fallback: string,
): string {
  return normalizeHexColor(raw) ?? fallback;
}
