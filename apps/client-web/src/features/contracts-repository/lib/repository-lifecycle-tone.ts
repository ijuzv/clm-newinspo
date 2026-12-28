import type { StatusTone } from '../../contract-management/lib/contract-status.js';
import type { RepositoryLifecycleStatus } from './repository-types.js';

const EMERALD: StatusTone = {
  badge:
    'border-emerald-200/90 bg-emerald-50/90 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200',
  dot: 'bg-emerald-500',
  rail: 'border-l-emerald-500',
  solid: 'border-emerald-500 bg-emerald-500 text-white',
};

const AMBER: StatusTone = {
  badge:
    'border-amber-200/90 bg-amber-50/90 text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200',
  dot: 'bg-amber-500',
  rail: 'border-l-amber-500',
  solid: 'border-amber-500 bg-amber-500 text-white',
};

const RED: StatusTone = {
  badge:
    'border-red-200/90 bg-red-50/90 text-red-700 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200',
  dot: 'bg-red-500',
  rail: 'border-l-red-500',
  solid: 'border-red-500 bg-red-500 text-white',
};

const INDIGO: StatusTone = {
  badge:
    'border-indigo-200 bg-indigo-50 text-indigo-900 dark:border-indigo-800 dark:bg-indigo-950/45 dark:text-indigo-200',
  dot: 'bg-brand',
  rail: 'border-l-brand',
  solid: 'border-brand bg-brand text-white',
};

const BY_STATUS: Record<RepositoryLifecycleStatus, StatusTone> = {
  active: EMERALD,
  upcoming: INDIGO,
  renewal: AMBER,
  amended: INDIGO,
  suspended: AMBER,
  expired: RED,
  cancelled: RED,
};

export function repositoryLifecycleTone(
  status: RepositoryLifecycleStatus,
): StatusTone {
  return BY_STATUS[status] ?? INDIGO;
}
