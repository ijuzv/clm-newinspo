import type { ComponentType, ReactNode, SVGProps } from 'react';
import { Link } from '@tanstack/react-router';
import { ArrowLeftIcon } from '@heroicons/react/24/outline';
import { useTranslation } from '@clm/language';
import { cn } from '../../features/form-builder/lib/utils.js';

export type PageWidth = 'narrow' | 'default' | 'wide' | 'full';

const widthClass: Record<PageWidth, string> = {
  narrow: 'clm-page--narrow',
  default: 'clm-page--default',
  wide: 'clm-page--wide',
  full: 'clm-page--full',
};

export function Page({
  children,
  width = 'default',
  className,
}: {
  children: ReactNode;
  width?: PageWidth;
  className?: string;
}) {
  return (
    <div className={cn('clm-page', widthClass[width], className)}>
      {children}
    </div>
  );
}

export function PageHeader({
  title,
  description,
  icon: Icon,
  actions,
  backTo,
  backSearch,
  backLabel,
  status,
  className,
  titleClassName,
  compact = false,
}: {
  title: string;
  description?: string;
  icon?: ComponentType<SVGProps<SVGSVGElement>>;
  actions?: ReactNode;
  /** When set, shows the back control in place of the page icon. */
  backTo?: string;
  /** Optional search params for the back link (e.g. list tab). */
  backSearch?: Record<string, unknown>;
  /** Accessible name for the back control (not shown as text). */
  backLabel?: string;
  /** Optional status badge (or other chip) next to the title. */
  status?: ReactNode;
  className?: string;
  /** Override title type — use `clm-num` for entity codes so digits stay tabular sans. */
  titleClassName?: string;
  /** Smaller title/subtitle and tighter header spacing. */
  compact?: boolean;
}) {
  const { t } = useTranslation();
  const label = backLabel ?? t('common:back');

  return (
    <div
      className={cn(
        'clm-page-header-block',
        compact && 'clm-page-header-block--compact',
        className,
      )}
    >
      <div className="clm-page-header flex w-full flex-col gap-3 sm:flex-row sm:flex-nowrap sm:items-center sm:justify-between sm:gap-4">
        <div className="flex min-w-0 flex-1 items-start gap-3 sm:items-center sm:gap-3.5">
          {backTo ? (
            <Link
              to={backTo}
              search={backSearch}
              className="clm-page-back mt-0.5 sm:mt-0"
              aria-label={label}
              title={label}
            >
              <ArrowLeftIcon className="clm-page-back-icon" aria-hidden />
            </Link>
          ) : Icon ? (
            <span className="clm-page-icon mt-0.5 flex shrink-0 items-center justify-center sm:mt-0">
              <Icon className="h-5 w-5" aria-hidden />
            </span>
          ) : null}
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <h1 className={cn('clm-page-title', titleClassName)}>{title}</h1>
              {status}
            </div>
            {description ? (
              <p className="clm-page-description">{description}</p>
            ) : null}
          </div>
        </div>
        {actions ? (
          <div className="clm-toolbar w-full shrink-0 sm:ms-auto sm:w-auto sm:max-w-none">
            {actions}
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function PageBody({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return <div className={cn('clm-page-body', className)}>{children}</div>;
}

export function PageSection({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return <section className={cn('clm-section', className)}>{children}</section>;
}

/** Full-height editor shell (workflow builder, form builder). */
export function BuilderShell({
  children,
  className,
  width = 'wide',
}: {
  children: ReactNode;
  className?: string;
  width?: PageWidth;
}) {
  return (
    <div
      className={cn(
        'clm-builder-shell',
        widthClass[width],
        'flex min-h-0 flex-1 flex-col',
        className,
      )}
    >
      {children}
    </div>
  );
}

export function BuilderHeader({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <header
      className={cn('clm-builder-header sticky top-0 z-20 shrink-0', className)}
    >
      {children}
    </header>
  );
}

export function BuilderBody({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'clm-builder-body min-h-0 flex-1 overflow-y-auto',
        className,
      )}
    >
      {children}
    </div>
  );
}

export function BuilderContent({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return <div className={cn('clm-builder-content', className)}>{children}</div>;
}
