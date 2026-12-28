/**
 * SQL returns totalBudgetSum beside totalRowCount on filtered pages.
 * Nest copies it — do not recompute from the page of rows.
 *
 * Prisma $queryRaw often returns Postgres `numeric` as Prisma.Decimal.
 * Prefer a float8 alias from SQL (`totalBudgetSumJs`) when present.
 */

import { Prisma } from '@clm/client-database';

function asFiniteNumber(raw: unknown): number | null {
  if (raw == null || raw === '') return null;
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null;
  if (typeof raw === 'bigint') {
    const n = Number(raw);
    return Number.isFinite(n) ? n : null;
  }
  if (typeof raw === 'string') {
    const n = Number(raw.trim());
    return Number.isFinite(n) ? n : null;
  }
  if (raw instanceof Prisma.Decimal) {
    const n = raw.toNumber();
    return Number.isFinite(n) ? n : null;
  }
  if (typeof raw === 'object') {
    const d = raw as { toNumber?: () => number; toString?: () => string };
    if (typeof d.toNumber === 'function') {
      try {
        const n = d.toNumber();
        if (Number.isFinite(n)) return n;
      } catch {
        /* fall through */
      }
    }
    if (typeof d.toString === 'function') {
      const text = d.toString();
      if (text && text !== '[object Object]') {
        const n = Number(text);
        if (Number.isFinite(n)) return n;
      }
    }
    // decimal.js plain shape after clone (s / e / d)
    try {
      const n = new Prisma.Decimal(raw as Prisma.Decimal.Value).toNumber();
      return Number.isFinite(n) ? n : null;
    } catch {
      return null;
    }
  }
  return null;
}

/** Prefer float8 alias from Nest SQL, then native totalBudgetSum. */
export function readAskAiBudgetSum(rows: readonly Record<string, unknown>[]): number | null {
  const row = rows[0];
  if (!row) return null;
  return (
    asFiniteNumber(row.totalBudgetSumJs) ?? asFiniteNumber(row.totalBudgetSum) ?? null
  );
}

export function formatAskAiBudgetMoney(
  sum: number | null | undefined,
  currency?: string | null,
): string {
  const amount = sum == null || !Number.isFinite(sum) ? 0 : sum;
  const formatted = new Intl.NumberFormat('en-US', {
    maximumFractionDigits: 2,
  }).format(amount);
  const cur = currency?.trim();
  return cur ? `${formatted} ${cur}` : formatted;
}

/** One-line answer for "sum / total budget" asks. */
export function formatAskAiBudgetSumProse(
  sum: number | null | undefined,
  opts?: { currency?: string | null; matchedCount?: number; noun?: string },
): string {
  const money = formatAskAiBudgetMoney(sum, opts?.currency);
  const n = opts?.matchedCount;
  const noun = opts?.noun?.trim();
  if (n != null && Number.isFinite(n) && noun) {
    return `Total budget across ${n} ${noun}: ${money}.`;
  }
  return `Total budget: ${money}.`;
}
