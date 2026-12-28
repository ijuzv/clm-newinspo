import {
  formatAppDate,
  formatAppDateTime,
} from '../../../lib/datetime/format-app-date.js';

export function formatMoney(
  amount: number | string | null | undefined,
  currency?: string | null,
) {
  if (amount == null || amount === '') return '—';
  const value = typeof amount === 'number' ? amount : Number(amount);
  if (!Number.isFinite(value)) return '—';
  try {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency: currency?.trim() || 'USD',
      maximumFractionDigits: 2,
    }).format(value);
  } catch {
    return String(value);
  }
}

/** Uses platform date format from localStorage / settings. */
export function formatDate(iso: string | null | undefined, locale?: string) {
  return formatAppDate(iso, locale);
}

/** Uses platform date + time formats from localStorage / settings. */
export function formatDateTime(iso: string | null | undefined, locale?: string) {
  return formatAppDateTime(iso, locale);
}
