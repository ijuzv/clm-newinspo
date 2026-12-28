import type { SentimentLabel } from '../api/types.js';

/** Theme-aware sentiment badge (list / drawer / cards). */
export const SENTIMENT_BADGE: Record<SentimentLabel, string> = {
  positive:
    'border-emerald-200/90 bg-emerald-50/90 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200',
  neutral: 'border-brand-border bg-brand-hover text-brand-ink/70',
  negative:
    'border-red-200/90 bg-red-50/90 text-red-700 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200',
  needs_review:
    'border-amber-200/90 bg-amber-50/90 text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200',
};

/** Larger pulse KPI tiles. */
export const SENTIMENT_PULSE: Record<
  'positive' | 'neutral' | 'negative' | 'needsReview',
  string
> = {
  positive:
    'border-emerald-300/80 bg-emerald-100/90 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/45 dark:text-emerald-200',
  neutral:
    'border-brand-border bg-brand-hover text-brand-ink dark:bg-brand-hover',
  negative:
    'border-red-300/80 bg-red-100/90 text-red-900 dark:border-red-800 dark:bg-red-950/45 dark:text-red-200',
  needsReview:
    'border-amber-300/80 bg-amber-100/90 text-amber-900 dark:border-amber-800 dark:bg-amber-950/45 dark:text-amber-200',
};

export const SENTIMENT_HEALTH =
  'border-brand/25 bg-[#EEF2FF]/70 text-brand-ink dark:border-brand/40 dark:bg-brand/15 dark:text-brand-accent';

/** Drawer / detail AI analysis panel. */
export const SENTIMENT_PANEL: Record<SentimentLabel, string> = {
  positive:
    'border-emerald-200 bg-emerald-50 text-emerald-950 dark:border-emerald-800 dark:bg-emerald-950/35 dark:text-emerald-100',
  neutral: 'border-brand-border bg-brand-hover text-brand-ink',
  negative:
    'border-red-200 bg-red-50 text-red-950 dark:border-red-800 dark:bg-red-950/35 dark:text-red-100',
  needs_review:
    'border-amber-200 bg-amber-50 text-amber-950 dark:border-amber-800 dark:bg-amber-950/35 dark:text-amber-100',
};

export const SENTIMENT_BAR: Record<SentimentLabel, string> = {
  positive: 'bg-emerald-600 dark:bg-emerald-500',
  neutral: 'bg-brand-ink/45 dark:bg-brand-accent/70',
  negative: 'bg-red-600 dark:bg-red-500',
  needs_review: 'bg-amber-500',
};

/** ECharts series — brand-aligned, readable on light + dark canvas. */
export const CHART_SENTIMENT = {
  positive: '#10b981',
  neutral: '#94a3b8',
  negative: '#ef4444',
} as const;

/** Category donut — indigo brand spectrum (not amber). */
export const DONUT_COLORS = [
  '#4f46e5',
  '#6366f1',
  '#818cf8',
  '#a5b4fc',
  '#3200b4',
  '#4338ca',
  '#c7d2fe',
  '#312e81',
] as const;

export function donutColor(index: number): string {
  if (index % DONUT_COLORS.length === 0 && typeof document !== 'undefined') {
    const brand = getComputedStyle(document.documentElement)
      .getPropertyValue('--clm-brand')
      .trim();
    if (brand) return brand;
  }
  return DONUT_COLORS[index % DONUT_COLORS.length];
}

export function readClmChartChrome() {
  if (typeof document === 'undefined') {
    return {
      ink: '#0f172a',
      muted: 'rgb(15 23 42 / 0.6)',
      border: '#e2e8f0',
      surface: '#ffffff',
    };
  }
  const s = getComputedStyle(document.documentElement);
  return {
    ink: s.getPropertyValue('--clm-ink').trim() || '#0f172a',
    muted: s.getPropertyValue('--clm-ink-muted').trim() || 'rgb(15 23 42 / 0.6)',
    border: s.getPropertyValue('--clm-border').trim() || '#e2e8f0',
    surface: s.getPropertyValue('--clm-surface').trim() || '#ffffff',
  };
}
