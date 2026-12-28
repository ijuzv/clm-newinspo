import type { CSSProperties } from 'react';

export const FIELD_COLOR_PRESETS = [
  // { label: 'Default', value: 'Default' },
  { label: 'Navy', value: '#1e3a5f' },
  { label: 'Slate', value: '#475569' },
  { label: 'Blue', value: '#2563eb' },
  { label: 'Green', value: '#16a34a' },
  { label: 'Emerald', value: '#047857' },
  { label: 'Amber', value: '#d97706' },
  { label: 'Red', value: '#dc2626' },
  { label: 'Purple', value: '#7c3aed' },
] as const;

export function labelColorStyle(color?: string): CSSProperties | undefined {
  return color ? { color } : undefined;
}

export function valueColorStyle(color?: string): CSSProperties | undefined {
  return color ? { color } : undefined;
}

export function mergeStyles(
  ...styles: Array<CSSProperties | undefined>
): CSSProperties | undefined {
  const merged = Object.assign({}, ...styles.filter(Boolean));
  return Object.keys(merged).length > 0 ? merged : undefined;
}

export function normalizeHexColor(input: string): string | undefined {
  const v = input.trim();
  if (!v) return undefined;
  if (/^#[0-9a-fA-F]{6}$/.test(v)) return v;
  if (/^[0-9a-fA-F]{6}$/.test(v)) return `#${v}`;
  return undefined;
}

function hexToRgb(hex: string): [number, number, number] {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function mixChannel(channel: number, toward: number, amount: number): number {
  return Math.round(channel + (toward - channel) * amount);
}

/**
 * L→R formheader gradient from a base hex — same dark→mid→light fade as
 * `from-emerald-950/95 via-emerald-900/90 to-emerald-800/85`.
 */
export function bannerGradientStyle(color?: string): CSSProperties | undefined {
  const hex = color ? normalizeHexColor(color) : undefined;
  if (!hex) return undefined;
  const [r, g, b] = hexToRgb(hex);
  const from = `rgba(${mixChannel(r, 0, 0.45)}, ${mixChannel(g, 0, 0.45)}, ${mixChannel(b, 0, 0.45)}, 0.95)`;
  const via = `rgba(${mixChannel(r, 0, 0.22)}, ${mixChannel(g, 0, 0.22)}, ${mixChannel(b, 0, 0.22)}, 0.9)`;
  const to = `rgba(${mixChannel(r, 255, 0.12)}, ${mixChannel(g, 255, 0.12)}, ${mixChannel(b, 255, 0.12)}, 0.85)`;
  return {
    backgroundImage: `linear-gradient(to right, ${from}, ${via}, ${to})`,
  };
}

/** ponytail: fails in DEV if gradient helper drifts */
if ((import.meta as ImportMeta & { env?: { DEV?: boolean } }).env?.DEV) {
  const g = bannerGradientStyle('#16a34a');
  console.assert(
    !!g?.backgroundImage &&
      String(g.backgroundImage).includes('linear-gradient(to right'),
    'bannerGradientStyle broken',
  );
}

