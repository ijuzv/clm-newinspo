import type { ReactElement, ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import { ArrowLeftIcon } from '@heroicons/react/24/outline';
import { useTranslation } from '@clm/language';
import { StatusBadge } from '../../user-management/components/shared/entity-ui.js';
import { NdaVerifiedBadge } from './nda-verified-badge.js';

export function VendorDetailHeader({
  title,
  subtitle,
  status,
  verified,
  backTo,
  actions,
}: {
  title: string;
  subtitle?: string;
  status: string;
  verified?: boolean;
  backTo?: string;
  actions?: ReactNode;
}): ReactElement {
  const { t } = useTranslation();

  return (
    <header className="sticky -top-1 z-20 -mx-1 mb-0 px-1 pt-0 pb-2 backdrop-blur">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          {backTo ? (
            <Link
              to={backTo}
              className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-brand-border text-brand-ink/70 hover:bg-brand-hover"
              aria-label={t('common:back')}
              title={t('common:back')}
            >
              <ArrowLeftIcon className="h-4 w-4" aria-hidden />
            </Link>
          ) : null}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-base font-semibold tracking-tight text-foreground sm:text-lg">
                {title}
              </h1>
              {verified ? <NdaVerifiedBadge /> : null}
              <StatusBadge status={status} />
            </div>
            {subtitle ? (
              <p className="truncate text-xs text-brand-muted">{subtitle}</p>
            ) : null}
          </div>
        </div>
        {actions ? (
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center sm:justify-end">
            {actions}
          </div>
        ) : null}
      </div>
    </header>
  );
}
