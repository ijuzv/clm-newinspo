/** Shared status colors for contract list, detail, and workflow activity. */

import {
  FORM_SUBMISSION_STATUS,
  SUBMISSION_APPROVAL_STATUS,
} from '@clm/workflow';

export type StatusTone = {
  /** Outline badge (list / detail / history). */
  badge: string;
  /** Timeline / indicator dot fill. */
  dot: string;
  /** List card left rail (`border-l-*`). */
  rail: string;
  /** Solid chip (e.g. list role badge). */
  solid: string;
};

const NEUTRAL_BADGE =
  'border-brand-border bg-brand-hover text-brand-ink/70';
const INDIGO_BADGE =
  'border-indigo-200 bg-indigo-50 text-indigo-900 dark:border-indigo-800 dark:bg-indigo-950/45 dark:text-indigo-200';
const VIOLET_BADGE =
  'border-violet-200 bg-violet-50 text-violet-900 dark:border-violet-800 dark:bg-violet-950/45 dark:text-violet-200';
const AMBER_BADGE =
  'border-amber-200/90 bg-amber-50/90 text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200';
const EMERALD_BADGE =
  'border-emerald-200/90 bg-emerald-50/90 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200';
const RED_BADGE =
  'border-red-200/90 bg-red-50/90 text-red-700 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200';

/**
 * Canonical tones for form submission, approval-level, and activity-audit statuses.
 * Keys are lowercase codes as returned by the API / SQL history functions.
 */
export const WORKFLOW_STATUS_TONES: Record<string, StatusTone> = {
  [FORM_SUBMISSION_STATUS.DRAFT]: {
    badge: NEUTRAL_BADGE,
    dot: 'bg-brand-ink/40',
    rail: 'border-l-brand-ink/35',
    solid: 'border-brand-ink/50 bg-brand-ink/70 text-white',
  },
  initiated: {
    badge: INDIGO_BADGE,
    dot: 'bg-brand',
    rail: 'border-l-brand',
    solid: 'border-brand bg-brand text-white',
  },
  reinitiated: {
    badge: INDIGO_BADGE,
    dot: 'bg-brand',
    rail: 'border-l-brand',
    solid: 'border-brand bg-brand text-white',
  },
  [FORM_SUBMISSION_STATUS.SUBMITTED]: {
    badge: INDIGO_BADGE,
    dot: 'bg-brand',
    rail: 'border-l-brand',
    solid: 'border-brand bg-brand text-white',
  },
  [FORM_SUBMISSION_STATUS.PENDING]: {
    badge: AMBER_BADGE,
    dot: 'bg-amber-500',
    rail: 'border-l-amber-500',
    solid: 'border-amber-500 bg-amber-500 text-white',
  },
  [FORM_SUBMISSION_STATUS.REVIEW]: {
    badge: VIOLET_BADGE,
    dot: 'bg-brand-accent',
    rail: 'border-l-brand-accent',
    solid: 'border-brand-accent bg-brand-accent text-white',
  },
  [SUBMISSION_APPROVAL_STATUS.APPROVED]: {
    badge: EMERALD_BADGE,
    dot: 'bg-emerald-500',
    rail: 'border-l-emerald-500',
    solid: 'border-emerald-500 bg-emerald-500 text-white',
  },
  [SUBMISSION_APPROVAL_STATUS.REJECT]: {
    badge: RED_BADGE,
    dot: 'bg-red-500',
    rail: 'border-l-red-500',
    solid: 'border-red-500 bg-red-500 text-white',
  },
  reject: {
    badge: RED_BADGE,
    dot: 'bg-red-500',
    rail: 'border-l-red-500',
    solid: 'border-red-500 bg-red-500 text-white',
  },
  [FORM_SUBMISSION_STATUS.REFERBACK]: {
    badge: AMBER_BADGE,
    dot: 'bg-amber-500',
    rail: 'border-l-amber-500',
    solid: 'border-amber-500 bg-amber-500 text-white',
  },
  refer_back: {
    badge: AMBER_BADGE,
    dot: 'bg-amber-500',
    rail: 'border-l-amber-500',
    solid: 'border-amber-500 bg-amber-500 text-white',
  },
  [FORM_SUBMISSION_STATUS.ESIGN_INITIATED]: {
    badge: INDIGO_BADGE,
    dot: 'bg-brand',
    rail: 'border-l-brand',
    solid: 'border-brand bg-brand text-white',
  },
  'esign-completed': {
    badge: INDIGO_BADGE,
    dot: 'bg-brand-accent',
    rail: 'border-l-brand-accent',
    solid: 'border-brand-accent bg-brand-accent text-white',
  },
  'witness esign-initiated': {
    badge: VIOLET_BADGE,
    dot: 'bg-brand-accent',
    rail: 'border-l-brand-accent',
    solid: 'border-brand-accent bg-brand-accent text-white',
  },
  'witness esign-completed': {
    badge: VIOLET_BADGE,
    dot: 'bg-brand-accent',
    rail: 'border-l-brand-accent',
    solid: 'border-brand-accent bg-brand-accent text-white',
  },
  [FORM_SUBMISSION_STATUS.COMPLETED]: {
    badge: EMERALD_BADGE,
    dot: 'bg-emerald-500',
    rail: 'border-l-emerald-500',
    solid: 'border-emerald-500 bg-emerald-500 text-white',
  },
  [FORM_SUBMISSION_STATUS.EXECUTED]: {
    badge:
      'border-emerald-200/90 bg-emerald-50/80 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200',
    dot: 'bg-emerald-600',
    rail: 'border-l-emerald-600',
    solid: 'border-emerald-600 bg-emerald-600 text-white',
  },
  [SUBMISSION_APPROVAL_STATUS.UPCOMING]: {
    badge: 'border-brand-border bg-brand-hover text-brand-ink/60',
    dot: 'bg-brand-ink/35',
    rail: 'border-l-brand-ink/30',
    solid: 'border-brand-ink/40 bg-brand-ink/55 text-white',
  },
};

const FALLBACK_TONE: StatusTone = {
  badge: NEUTRAL_BADGE,
  dot: 'bg-brand-ink/40',
  rail: 'border-l-brand-ink/35',
  solid: 'border-brand-ink/50 bg-brand-ink/65 text-white',
};

/** Normalize API / SQL status codes for lookup. */
export function normalizeWorkflowStatus(status: string): string {
  return status.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function workflowStatusTone(status: string): StatusTone {
  const key = normalizeWorkflowStatus(status);
  if (WORKFLOW_STATUS_TONES[key]) return WORKFLOW_STATUS_TONES[key]!;

  // Underscore ↔ space (e.g. refer_back vs refer back)
  const underscored = key.replace(/ /g, '_');
  const spaced = key.replace(/_/g, ' ');
  if (WORKFLOW_STATUS_TONES[underscored]) return WORKFLOW_STATUS_TONES[underscored]!;
  if (WORKFLOW_STATUS_TONES[spaced]) return WORKFLOW_STATUS_TONES[spaced]!;

  // Fuzzy: any esign / witness variant from audit SQL
  if (key.includes('witness') && key.includes('esign')) {
    return key.includes('completed')
      ? WORKFLOW_STATUS_TONES['witness esign-completed']!
      : WORKFLOW_STATUS_TONES['witness esign-initiated']!;
  }
  if (key.includes('esign')) {
    return key.includes('completed')
      ? WORKFLOW_STATUS_TONES['esign-completed']!
      : WORKFLOW_STATUS_TONES[FORM_SUBMISSION_STATUS.ESIGN_INITIATED]!;
  }
  if (key.includes('refer')) {
    return WORKFLOW_STATUS_TONES[FORM_SUBMISSION_STATUS.REFERBACK]!;
  }
  if (key.includes('reject')) {
    return WORKFLOW_STATUS_TONES[SUBMISSION_APPROVAL_STATUS.REJECT]!;
  }

  return FALLBACK_TONE;
}

/** @deprecated Prefer workflowStatusTone(status).badge — kept for existing callers. */
export const submissionStatusStyle: Record<string, string> = Object.fromEntries(
  Object.entries(WORKFLOW_STATUS_TONES).map(([k, v]) => [k, v.badge]),
);

export const workflowStepStyle: Record<string, { node: string; pill: string }> =
  {
    [SUBMISSION_APPROVAL_STATUS.UPCOMING]: {
      node: 'border-brand-border bg-brand-hover text-brand-muted',
      pill: WORKFLOW_STATUS_TONES[SUBMISSION_APPROVAL_STATUS.UPCOMING]!.badge,
    },
    [SUBMISSION_APPROVAL_STATUS.PENDING]: {
      node: 'border-amber-400 bg-amber-50 text-amber-900 ring-4 ring-amber-100 dark:bg-amber-950/40 dark:text-amber-200 dark:ring-amber-900/40',
      pill: WORKFLOW_STATUS_TONES[SUBMISSION_APPROVAL_STATUS.PENDING]!.badge,
    },
    [SUBMISSION_APPROVAL_STATUS.APPROVED]: {
      node: 'border-emerald-400 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200',
      pill: WORKFLOW_STATUS_TONES[SUBMISSION_APPROVAL_STATUS.APPROVED]!.badge,
    },
    [SUBMISSION_APPROVAL_STATUS.REJECT]: {
      node: 'border-red-400 bg-red-50 text-red-800 dark:bg-red-950/40 dark:text-red-200',
      pill: WORKFLOW_STATUS_TONES[SUBMISSION_APPROVAL_STATUS.REJECT]!.badge,
    },
    reject: {
      node: 'border-red-400 bg-red-50 text-red-800 dark:bg-red-950/40 dark:text-red-200',
      pill: WORKFLOW_STATUS_TONES[SUBMISSION_APPROVAL_STATUS.REJECT]!.badge,
    },
    [FORM_SUBMISSION_STATUS.REFERBACK]: {
      node: 'border-orange-400 bg-orange-50 text-orange-900 dark:bg-orange-950/40 dark:text-orange-200',
      pill: WORKFLOW_STATUS_TONES[FORM_SUBMISSION_STATUS.REFERBACK]!.badge,
    },
    refer_back: {
      node: 'border-orange-400 bg-orange-50 text-orange-900 dark:bg-orange-950/40 dark:text-orange-200',
      pill: WORKFLOW_STATUS_TONES.refer_back!.badge,
    },
    [FORM_SUBMISSION_STATUS.ESIGN_INITIATED]: {
      node: 'border-indigo-400 bg-indigo-50 text-indigo-800 dark:bg-indigo-950/40 dark:text-indigo-200',
      pill: WORKFLOW_STATUS_TONES[FORM_SUBMISSION_STATUS.ESIGN_INITIATED]!.badge,
    },
  };

export function workflowStepClasses(status: string): {
  node: string;
  pill: string;
} {
  const key = status.trim().toLowerCase();
  return (
    workflowStepStyle[key] ?? {
      node: 'border-brand-border bg-brand-hover text-brand-ink/70',
      pill: workflowStatusTone(status).badge,
    }
  );
}
