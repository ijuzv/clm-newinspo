import React from 'react';
import { Link } from '@tanstack/react-router';
import { ArrowLeftIcon } from '@heroicons/react/24/outline';
import { useTranslation } from '@clm/language';
import { Badge } from '../../form-builder/ui/badge.js';
import { workflowStatusTone } from '../lib/contract-status.js';
import type { GetFormSubmissionResult } from '../types.js';

type Props = {
  submission: GetFormSubmissionResult;
  /** Static list/path back link. Ignored when `onBack` is set. */
  backTo?: string;
  /** Optional search params for the back link (e.g. list tab + page). */
  backSearch?: Record<string, unknown>;
  /** Prefer for dynamic parent detail navigation (typed route + params). */
  onBack?: () => void;
  actions?: React.ReactNode;
  /**
   * Replaces the form-submission status badge (e.g. repository lifecycle).
   * Pass `null` to hide status entirely.
   */
  statusBadge?: React.ReactNode | null;
};

/** Sticky compact page header — title and actions only. */
export function ContractDetailHeader({
  submission,
  backTo,
  backSearch,
  onBack,
  actions,
  statusBadge,
}: Props): React.ReactElement {
  const { t } = useTranslation();
  const tone = workflowStatusTone(submission.status);
  const backClassName =
    'inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-brand-border text-brand-ink/70 hover:bg-brand-hover';

  const resolvedStatus =
    statusBadge === null
      ? null
      : (statusBadge ?? (
        <Badge
          variant="tone"
          className={`shrink-0 capitalize ${tone.badge}`}
        >
          {t(`contracts:${submission.status}`, {
            defaultValue: submission.status,
          })}
        </Badge>
      ));

  return (
    <header className="sticky -top-1 z-20 -mx-1 mb-0 px-1 pt-0 pb-2 backdrop-blur">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          {onBack ? (
            <button
              type="button"
              className={backClassName}
              aria-label={t('common:back')}
              title={t('common:back')}
              onClick={onBack}
            >
              <ArrowLeftIcon className="h-4 w-4" aria-hidden />
            </button>
          ) : backTo ? (
            <Link
              to={backTo}
              search={backSearch}
              className={backClassName}
              aria-label={t('common:back')}
              title={t('common:back')}
            >
              <ArrowLeftIcon className="h-4 w-4" aria-hidden />
            </Link>
          ) : null}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-base font-semibold tracking-tight text-foreground sm:text-lg">
                {t('contracts:contractDetail')}
              </h1>
              {resolvedStatus}
            </div>
            <p
              className="truncate font-mono text-xs text-brand-muted"
              title={submission.reference}
            >
              {submission.reference}
            </p>
          </div>
        </div>
        {actions ? (
          <div className="flex flex-wrap items-center justify-end gap-2">
            {actions}
          </div>
        ) : null}
      </div>
    </header>
  );
}
