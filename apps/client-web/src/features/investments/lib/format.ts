import type {
  Investment,
  InvestmentCurrency,
  InvestmentStatus,
} from './types.js';

export function money(amount: number, currency: InvestmentCurrency | string) {
  return new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatCompactMoney(amount: number, currency: string) {
  return new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency,
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(amount);
}

export function formatDate(iso: string | null | undefined) {
  if (!iso) return '—';
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat(undefined, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(d);
}

export function formatFileSize(bytes?: number) {
  if (bytes == null || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Calendar-day diff; never negative. */
export function remainingPeriodLabel(
  maturityDate: string | null,
  t: (key: string, opts?: Record<string, unknown>) => string,
): string {
  if (!maturityDate) return '—';
  const today = startOfToday();
  const maturity = new Date(`${maturityDate}T00:00:00`);
  if (Number.isNaN(maturity.getTime())) return '—';
  const ms = maturity.getTime() - today.getTime();
  if (ms < 0) return t('investments:period.matured');
  const days = Math.ceil(ms / 86_400_000);
  return t('investments:period.daysRemaining', { days });
}

export function startOfToday() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

export function deriveStatus(row: Investment): InvestmentStatus {
  if (row.status === 'CANCELLED') return 'CANCELLED';
  if (row.maturityDate) {
    const maturity = new Date(`${row.maturityDate}T00:00:00`);
    if (!Number.isNaN(maturity.getTime()) && maturity < startOfToday()) {
      return 'MATURED';
    }
  }
  return row.status === 'MATURED' ? 'MATURED' : 'ACTIVE';
}

export function isUpcomingMaturity(row: Investment, withinDays = 90) {
  if (deriveStatus(row) !== 'ACTIVE' || !row.maturityDate) return false;
  const maturity = new Date(`${row.maturityDate}T00:00:00`);
  if (Number.isNaN(maturity.getTime())) return false;
  const today = startOfToday();
  const diff = Math.ceil(
    (maturity.getTime() - today.getTime()) / 86_400_000,
  );
  return diff >= 0 && diff <= withinDays;
}
