import type { RfpListItem } from './types.js';

export function daysUntil(iso: string | null): number | null {
  if (!iso) return null;
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return null;
  return Math.ceil((then - Date.now()) / 86_400_000);
}

export function money(amount: string | null, currency: string | null): string {
  if (!amount) return '—';
  const n = Number(amount);
  if (Number.isNaN(n)) return amount;
  return new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency: currency || 'USD',
    maximumFractionDigits: 0,
  }).format(n);
}

export function rowTitle(row: RfpListItem): string {
  return row.rfpName ?? row.rfpNumber ?? 'Untitled RFP';
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

export function needsDecision(row: RfpListItem): boolean {
  if (/award|cancel|closed|reject/i.test(row.status)) return false;
  if (/pending|refer|evaluat|no_proposals|draft/i.test(row.status)) return true;
  const days = daysUntil(row.submissionDeadline);
  return days != null && days <= 10;
}
