import type { RepositoryLifecycleStatus } from './repository-types.js';

/** Workflow states that promote a contract into the repository catalog. */
export const REPOSITORY_ENTRY_STATUSES = ['executed', 'completed'] as const;

export type RepositoryEntryGateStatus =
  (typeof REPOSITORY_ENTRY_STATUSES)[number];

export function qualifiesForRepository(
  submissionStatus: string,
): submissionStatus is RepositoryEntryGateStatus {
  const normalized = submissionStatus.toLowerCase().replace(/_/g, '-');
  return normalized === 'executed' || normalized === 'completed';
}

function daysUntil(endDate: string): number {
  const end = new Date(endDate);
  const now = new Date();
  return Math.ceil((end.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
}

function isWithinTerm(
  startDate: string,
  endDate: string,
  at = new Date(),
): boolean {
  const start = new Date(startDate);
  const end = new Date(endDate);
  return at >= start && at <= end;
}

/**
 * Repository lifecycle (active / expired / amend / closed) from stored base,
 * contract term, and budget consumption.
 */
export function deriveRepositoryLifecycle(input: {
  baseStatus: RepositoryLifecycleStatus;
  startDate: string;
  endDate: string;
  budgetAmount: number;
  spentAmount: number;
}): RepositoryLifecycleStatus {
  const { baseStatus, startDate, endDate, budgetAmount, spentAmount } = input;



  if (baseStatus === 'cancelled') return 'cancelled';
  if (baseStatus === 'amended') return 'amended';

  const budgetExhausted =
    budgetAmount > 0 && spentAmount >= budgetAmount * 0.999;

  if (budgetExhausted) return 'expired';

  const days = daysUntil(endDate);
  if (days < 0) return 'expired';

  if (!isWithinTerm(startDate, endDate)) {
    return days < 0 ? 'expired' : 'active';
  }

  if (baseStatus === 'expired') return 'expired';

  return 'active';
}

if (import.meta.env?.MODE === 'development') {
  console.assert(
    deriveRepositoryLifecycle({
      baseStatus: 'active',
      startDate: '2020-01-01',
      endDate: '2020-12-31',
      budgetAmount: 100,
      spentAmount: 10,
    }) === 'expired',
  );
  console.assert(
    deriveRepositoryLifecycle({
      baseStatus: 'active',
      startDate: '2026-01-01',
      endDate: '2027-01-01',
      budgetAmount: 100,
      spentAmount: 100,
    }) === 'expired',
  );
  console.assert(qualifiesForRepository('completed'));
}
