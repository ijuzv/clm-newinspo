import type { StatusTone } from '../../contract-management/lib/contract-status.js';
import { PROPOSAL_STATUS } from '@clm/workflow';

const NEUTRAL: StatusTone = {
  badge:
    'border-brand-border bg-brand-hover text-brand-ink/70 dark:border-brand-border dark:bg-brand-hover dark:text-brand-ink/70',
  dot: 'bg-brand-hover',
  rail: 'border-l-brand-border',
  solid: 'border-brand-border bg-brand-hover text-white',
};

const NEUTRAL_MUTED: StatusTone = {
  badge:
    'border-brand-border bg-brand-hover text-brand-muted dark:border-brand-border dark:bg-brand-hover dark:text-brand-ink/45',
  dot: 'bg-brand-border',
  rail: 'border-l-brand-border',
  solid: 'border-brand-border bg-brand-border text-white',
};

const SKY: StatusTone = {
  badge:
    'border-sky-200 bg-sky-50 text-sky-900 dark:border-sky-800 dark:bg-sky-950/35 dark:text-sky-200',
  dot: 'bg-sky-500',
  rail: 'border-l-sky-500',
  solid: 'border-sky-500 bg-sky-500 text-white',
};

const INDIGO: StatusTone = {
  badge:
    'border-indigo-200 bg-indigo-50 text-indigo-900 dark:border-indigo-800 dark:bg-indigo-950/45 dark:text-indigo-200',
  dot: 'bg-indigo-500',
  rail: 'border-l-indigo-500',
  solid: 'border-indigo-500 bg-indigo-500 text-white',
};

const VIOLET: StatusTone = {
  badge:
    'border-violet-200 bg-violet-50 text-violet-900 dark:border-violet-800 dark:bg-violet-950/45 dark:text-violet-200',
  dot: 'bg-violet-500',
  rail: 'border-l-violet-500',
  solid: 'border-violet-500 bg-violet-500 text-white',
};

const YELLOW: StatusTone = {
  badge:
    'border-yellow-200 bg-yellow-50 text-yellow-700 dark:border-yellow-800 dark:bg-yellow-950/35 dark:text-yellow-200',
  dot: 'bg-yellow-500',
  rail: 'border-l-yellow-500',
  solid: 'border-yellow-500 bg-yellow-500 text-white',
};

const AMBER: StatusTone = {
  badge:
    'border-amber-200/90 bg-amber-50/90 text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200',
  dot: 'bg-amber-500',
  rail: 'border-l-amber-500',
  solid: 'border-amber-500 bg-amber-500 text-white',
};

const ORANGE: StatusTone = {
  badge:
    'border-orange-200 bg-orange-50 text-orange-800 dark:border-orange-800 dark:bg-orange-950/35 dark:text-orange-200',
  dot: 'bg-orange-500',
  rail: 'border-l-orange-500',
  solid: 'border-orange-500 bg-orange-500 text-white',
};

const TEAL: StatusTone = {
  badge:
    'border-teal-200 bg-teal-50 text-teal-800 dark:border-teal-800 dark:bg-teal-950/35 dark:text-teal-200',
  dot: 'bg-teal-500',
  rail: 'border-l-teal-500',
  solid: 'border-teal-500 bg-teal-500 text-white',
};

const EMERALD: StatusTone = {
  badge:
    'border-emerald-200/90 bg-emerald-50/90 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200',
  dot: 'bg-emerald-500',
  rail: 'border-l-emerald-500',
  solid: 'border-emerald-500 bg-emerald-500 text-white',
};

const RED: StatusTone = {
  badge:
    'border-red-200/90 bg-red-50/90 text-red-700 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200',
  dot: 'bg-red-500',
  rail: 'border-l-red-500',
  solid: 'border-red-500 bg-red-500 text-white',
};

const BY_STATUS: Record<string, StatusTone> = {
  [PROPOSAL_STATUS.DRAFT]: NEUTRAL,
  [PROPOSAL_STATUS.OPEN]: SKY,
  invited: NEUTRAL,
  in_progress: AMBER,
  [PROPOSAL_STATUS.SUBMITTED]: INDIGO,
  [PROPOSAL_STATUS.PENDING_APPROVAL]: YELLOW,
  [PROPOSAL_STATUS.UNDER_REVIEW]: VIOLET,
  [PROPOSAL_STATUS.NEED_CLARIFICATION]: ORANGE,
  [PROPOSAL_STATUS.SHORTLISTED]: TEAL,
  approved: EMERALD,
  [PROPOSAL_STATUS.SELECTED]: EMERALD,
  [PROPOSAL_STATUS.REJECTED]: RED,
  [PROPOSAL_STATUS.DECLINED]: RED,
  [PROPOSAL_STATUS.WITHDRAWN]: NEUTRAL_MUTED,
  completed: EMERALD,
};

const FALLBACK = NEUTRAL;

/** Normalize API / UI status codes for tone lookup. */
export function normalizeProposalStatus(status?: string | null): string {
  const raw = (status ?? PROPOSAL_STATUS.DRAFT).trim().toLowerCase();
  if (!raw) return PROPOSAL_STATUS.DRAFT;
  return raw.replace(/\s+/g, '_');
}

export function proposalStatusTone(status?: string | null): StatusTone {
  const key = normalizeProposalStatus(status);
  return (
    BY_STATUS[key] ??
    BY_STATUS[key.replace(/_/g, ' ')] ??
    FALLBACK
  );
}
