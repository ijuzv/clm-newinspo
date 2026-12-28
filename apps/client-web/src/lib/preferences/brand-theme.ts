/** Tenant brand colors → CSS tokens. Contrast floors: text 4.5:1, UI 3:1. */

export const DEFAULT_PRIMARY_COLOR = '#4f46e5';
export const DEFAULT_SECONDARY_COLOR = '#3200b4';
export const BRAND_CACHE_KEY = 'clm-brand';

const LIGHT_INK = '#0f172a';
const DARK_INK = '#e8eaf6';
const LIGHT_BG = '#ffffff';
const DARK_BG = '#0f1219';
const HEX6 = /^#?[0-9a-fA-F]{6}$/;
const HEX3 = /^#?[0-9a-fA-F]{3}$/;

export type BrandColors = {
  primaryColor: string;
  secondaryColor: string;
};

type Rgb = [number, number, number];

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

export function resolveBrandColors(
  primary?: string | null,
  secondary?: string | null,
): BrandColors {
  return {
    primaryColor: normalizeHexColor(primary) ?? DEFAULT_PRIMARY_COLOR,
    secondaryColor: normalizeHexColor(secondary) ?? DEFAULT_SECONDARY_COLOR,
  };
}

function parseRgb(hex: string): Rgb {
  const h = hex.replace('#', '');
  return [
    Number.parseInt(h.slice(0, 2), 16),
    Number.parseInt(h.slice(2, 4), 16),
    Number.parseInt(h.slice(4, 6), 16),
  ];
}

function toHex([r, g, b]: Rgb): string {
  return `#${[r, g, b]
    .map((n) => Math.round(n).toString(16).padStart(2, '0'))
    .join('')}`;
}

function channel(c: number): number {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

export function relativeLuminance(hex: string): number {
  const [r, g, b] = parseRgb(hex);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

export function contrastRatio(a: string, b: string): number {
  const l1 = relativeLuminance(a);
  const l2 = relativeLuminance(b);
  const [hi, lo] = l1 > l2 ? [l1, l2] : [l2, l1];
  return (hi + 0.05) / (lo + 0.05);
}

function mix(hex: string, toward: Rgb, t: number): string {
  const src = parseRgb(hex);
  return toHex([
    src[0] + (toward[0] - src[0]) * t,
    src[1] + (toward[1] - src[1]) * t,
    src[2] + (toward[2] - src[2]) * t,
  ]);
}

/** Darken or lighten until `min` contrast against `against`. */
export function ensureContrast(
  color: string,
  against: string,
  min: number,
): string {
  if (contrastRatio(color, against) >= min) return color;
  const toward: Rgb =
    relativeLuminance(against) > 0.5 ? [0, 0, 0] : [255, 255, 255];
  for (let i = 1; i <= 24; i++) {
    const next = mix(color, toward, i / 24);
    if (contrastRatio(next, against) >= min) return next;
  }
  return toward[0] === 0 ? '#000000' : '#ffffff';
}

function buttonPair(primary: string): { bg: string; fg: string } {
  if (contrastRatio(primary, '#ffffff') >= 4.5) {
    return { bg: primary, fg: '#ffffff' };
  }
  if (contrastRatio(primary, LIGHT_INK) >= 4.5) {
    return { bg: primary, fg: LIGHT_INK };
  }
  return { bg: ensureContrast(primary, '#ffffff', 4.5), fg: '#ffffff' };
}

function isDarkTheme(): boolean {
  if (typeof document === 'undefined') return false;
  const root = document.documentElement;
  return root.classList.contains('dark') || root.dataset.theme === 'dark';
}

export function readCachedBrand(): BrandColors | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(BRAND_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<BrandColors>;
    const primary = normalizeHexColor(parsed.primaryColor);
    const secondary = normalizeHexColor(parsed.secondaryColor);
    if (!primary || !secondary) return null;
    return { primaryColor: primary, secondaryColor: secondary };
  } catch {
    return null;
  }
}

export function writeCachedBrand(colors: BrandColors) {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(BRAND_CACHE_KEY, JSON.stringify(colors));
  } catch {
    /* private mode / quota */
  }
}

export function clearCachedBrand() {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.removeItem(BRAND_CACHE_KEY);
  } catch {
    /* private mode */
  }
}

export function applyBrandTheme(
  colors: BrandColors,
  opts?: { persist?: boolean },
) {
  if (typeof document === 'undefined') return;
  const resolved = resolveBrandColors(colors.primaryColor, colors.secondaryColor);
  const dark = isDarkTheme();
  const bg = dark ? DARK_BG : LIGHT_BG;
  const button = buttonPair(resolved.primaryColor);
  const link = ensureContrast(resolved.primaryColor, bg, 4.5);
  const focus = ensureContrast(resolved.primaryColor, bg, 3);
  const accentText = ensureContrast(resolved.secondaryColor, bg, 4.5);
  const hover = ensureContrast(resolved.secondaryColor, bg, 3);
  const root = document.documentElement;
  const set = (name: string, value: string) => root.style.setProperty(name, value);

  set('--clm-brand', button.bg);
  set('--color-brand', button.bg);
  set('--accent', button.bg);
  set('--heroui-primary', button.bg);
  set('--clm-sidebar-accent', button.bg);
  set('--accent-foreground', button.fg);
  set('--focus', focus);
  set('--link', link);
  set('--clm-brand-hover', hover);
  set('--clm-brand-pressed', ensureContrast(hover, bg, 3));
  set('--color-brand-accent', accentText);
  set(
    '--clm-sidebar-active',
    dark
      ? `color-mix(in srgb, ${button.bg} 22%, transparent)`
      : `color-mix(in srgb, ${button.bg} 10%, transparent)`,
  );

  if (opts?.persist !== false) writeCachedBrand(resolved);
}

export function applyCachedBrandTheme() {
  applyBrandTheme(
    readCachedBrand() ?? {
      primaryColor: DEFAULT_PRIMARY_COLOR,
      secondaryColor: DEFAULT_SECONDARY_COLOR,
    },
    { persist: false },
  );
}

export function brandNeedsContrastAdjust(
  colors: BrandColors,
  dark = false,
): boolean {
  const bg = dark ? DARK_BG : LIGHT_BG;
  const button = buttonPair(colors.primaryColor);
  return (
    button.bg !== colors.primaryColor ||
    ensureContrast(colors.primaryColor, bg, 4.5) !== colors.primaryColor ||
    ensureContrast(colors.secondaryColor, bg, 4.5) !== colors.secondaryColor
  );
}

export { LIGHT_INK, DARK_INK };
