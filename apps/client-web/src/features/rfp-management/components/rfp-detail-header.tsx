import React from 'react';
import { Link } from '@tanstack/react-router';
import { ArrowLeftIcon } from '@heroicons/react/24/outline';
import { useTranslation } from '@clm/language';
import { RfpStatusBadge } from './rfp-badges.js';
import type { RfpListTab } from '../lib/rfp-list-tabs.js';

export function RfpDetailHeader({
  title,
  subtitle,
  status,
  backTo = '/rfp-management',
  backSearch,
  actions,
}: {
  title: string;
  subtitle?: string;
  status: string;
  backTo?: string;
  backSearch?: { tabType?: RfpListTab; page?: number; pageSize?: number };
  actions?: React.ReactNode;
}): React.ReactElement {
  const { t } = useTranslation();

  return (
    <header className="sticky -top-1 z-20 -mx-1 mb-0 px-1 pt-0 pb-2 backdrop-blur">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <Link
            to={backTo}
            search={backSearch}
            className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-brand-border text-brand-ink/70 hover:bg-brand-hover"
            aria-label={t('common:back')}
            title={t('common:back')}
          >
            <ArrowLeftIcon className="h-4 w-4" aria-hidden />
          </Link>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-base font-semibold tracking-tight text-foreground sm:text-lg">
                {t('rfp:detail.pageTitle')}
              </h1>
              <RfpStatusBadge status={status} />
            </div>
            <p className="truncate text-xs text-brand-muted">
              {subtitle || title}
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
