import type { ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import {
  BeakerIcon,
  ChevronRightIcon,
  MagnifyingGlassIcon,
} from '@heroicons/react/24/outline';
import { Card, Input } from '@heroui/react';
import { useTranslation } from '@clm/language';
import { Button } from '../../form-builder/ui/button.js';
import {
  Page,
  PageBody,
  type PageWidth,
} from '../../../components/layout/page.js';
import { UmSelect } from '../../user-management/components/shared/um-select.js';
import { umInputClass } from '../../user-management/components/shared/um-styles.js';
import { cn } from '../../form-builder/lib/utils.js';

export function DemoPageBadge({ className }: { className?: string }) {
  const { t } = useTranslation();
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-md border border-amber-300/80 bg-amber-50 px-2 py-0.5 text-[0.6875rem] font-bold uppercase tracking-wider text-amber-950 shadow-sm',
        className,
      )}
      title={t('common:demoPageBadgeHint')}
    >
      <BeakerIcon className="h-3.5 w-3.5" aria-hidden />
      {t('common:demoPageBadge')}
    </span>
  );
}

function DemoPageBadgeRow() {
  return (
    <div className="clm-demo-badge-row flex">
      <DemoPageBadge />
    </div>
  );
}

/** Full-height page: main shell does not scroll; body scrolls with hidden scrollbar. */
export function FeatureScrollPage({
  width = 'full',
  header,
  children,
  bodyClassName,
  demo = false,
  formSurface = false,
}: {
  width?: PageWidth;
  header: ReactNode;
  children: ReactNode;
  bodyClassName?: string;
  /** Shows the simulation badge above the page header. */
  demo?: boolean;
  /** White (light) / surface gray (dark) page background for create/edit forms. */
  formSurface?: boolean;
}) {
  return (
    <div
      className={cn(
        'clm-feature-shell',
        formSurface && 'clm-feature-shell--form',
      )}
    >
      <Page
        width={width}
        className="clm-page--viewport flex min-h-0 flex-1 flex-col overflow-hidden"
      >
        <div className="shrink-0">
          {demo ? <DemoPageBadgeRow /> : null}
          {header}
        </div>
        <PageBody
          className={cn(
            'clm-page-body--scroll clm-scroll-hidden min-h-0 flex-1 overflow-y-auto',
            bodyClassName,
          )}
        >
          {children}
        </PageBody>
      </Page>
    </div>
  );
}

/** Scrollable body only (loading / error states). */
export function FeatureScrollPageSimple({
  children,
  width = 'full',
  demo = false,
  formSurface = false,
}: {
  children: ReactNode;
  width?: PageWidth;
  demo?: boolean;
  formSurface?: boolean;
}) {
  return (
    <div
      className={cn(
        'clm-feature-shell',
        formSurface && 'clm-feature-shell--form',
      )}
    >
      <Page
        width={width}
        className="clm-page--viewport flex min-h-0 flex-1 flex-col overflow-hidden"
      >
        <PageBody
          className={cn(
            'clm-page-body--scroll clm-scroll-hidden min-h-0 flex-1 overflow-y-auto',
          )}
        >
          {demo ? <DemoPageBadgeRow /> : null}
          {children}
        </PageBody>
      </Page>
    </div>
  );
}

type KpiItem = {
  label: string;
  value: number | string;
  hint?: string;
  accent?: 'default' | 'sky' | 'amber' | 'emerald' | 'violet';
};

const kpiAccent: Record<NonNullable<KpiItem['accent']>, string> = {
  default: 'border-brand-border bg-clm-surface',
  sky: 'border-brand-border bg-indigo-50/60 dark:bg-indigo-950/35',
  amber: 'border-brand-border bg-amber-50/40 dark:bg-amber-950/30',
  emerald: 'border-brand-border bg-emerald-50/40 dark:bg-emerald-950/30',
  violet: 'border-brand-border bg-violet-50/60 dark:bg-violet-950/35',
};

/** Header action — outline button link (matches contract repository → finance). */
export function ProcurementPageLink({
  to,
  params,
  children,
  className,
}: {
  to: string;
  params?: Record<string, string>;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Button variant="outline" size="sm" className={className} asChild>
      <Link to={to} params={params}>
        {children}
      </Link>
    </Button>
  );
}

export type ProcurementSegmentAccent =
  | 'slate'
  | 'sky'
  | 'emerald'
  | 'amber'
  | 'violet';

const segmentAccent: Record<
  ProcurementSegmentAccent,
  { border: string; bar: string; header: string }
> = {
  slate: {
    border: 'border-brand-border',
    bar: 'bg-brand',
    header: 'from-brand-hover to-clm-surface',
  },
  sky: {
    border: 'border-brand-border',
    bar: 'bg-brand',
    header: 'from-indigo-50/80 to-clm-surface dark:from-indigo-950/40',
  },
  emerald: {
    border: 'border-brand-border',
    bar: 'bg-emerald-500',
    header: 'from-emerald-50/70 to-clm-surface dark:from-emerald-950/35',
  },
  amber: {
    border: 'border-brand-border',
    bar: 'bg-amber-500',
    header: 'from-amber-50/70 to-clm-surface dark:from-amber-950/35',
  },
  violet: {
    border: 'border-brand-border',
    bar: 'bg-brand-accent',
    header: 'from-violet-50/80 to-clm-surface dark:from-violet-950/40',
  },
};

/** Bordered section with accent bar — visually separates page blocks. */
export function ProcurementSegment({
  title,
  description,
  accent = 'slate',
  children,
  className,
  actions,
  hideAccentBar = false,
}: {
  title?: string;
  description?: string;
  accent?: ProcurementSegmentAccent;
  children: ReactNode;
  className?: string;
  actions?: ReactNode;
  /** Hide the left color stripe (e.g. dashboard tab panels). */
  hideAccentBar?: boolean;
}) {
  const tone = segmentAccent[accent];
  return (
    <section
      className={cn(
        'overflow-hidden rounded-xl border bg-clm-surface shadow-[var(--clm-shadow-sm)]',
        tone.border,
        className,
      )}
    >
      <div className="flex min-w-0">
        {hideAccentBar ? null : (
          <div className={cn('w-1 shrink-0', tone.bar)} aria-hidden />
        )}
        <div className="min-w-0 flex-1">
          {title ? (
            <header
              className={cn(
                'border-b border-brand-border bg-linear-to-r px-4 py-3.5 sm:px-5',
                tone.header,
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="clm-section-title text-lg">{title}</h2>
                  {description ? (
                    <p className="mt-0.5 text-xs leading-snug text-brand-ink/60">
                      {description}
                    </p>
                  ) : null}
                </div>
                {actions ? (
                  <div className="shrink-0">{actions}</div>
                ) : null}
              </div>
            </header>
          ) : null}
          <div className="p-4 sm:p-5">{children}</div>
        </div>
      </div>
    </section>
  );
}

export type QuickNavAccent = ProcurementSegmentAccent;

const quickNavAccent: Record<QuickNavAccent, string> = {
  slate: 'border-brand-border bg-brand-hover/40 hover:border-brand-border',
  sky: 'border-sky-200 bg-sky-50/50 hover:border-sky-300',
  emerald: 'border-emerald-200 bg-emerald-50/45 hover:border-emerald-300',
  amber: 'border-amber-200 bg-amber-50/45 hover:border-amber-300',
  violet: 'border-violet-200 bg-violet-50/45 hover:border-violet-300',
};

export function KpiStrip({
  items,
  compact,
  className,
}: {
  items: KpiItem[];
  /** Tighter padding/type and denser grid for 5+ metrics in one row. */
  compact?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        compact
          ? 'grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5'
          : 'grid gap-3 sm:grid-cols-2 xl:grid-cols-4',
        className,
      )}
    >
      {items.map((item) => (
        <div
          key={item.label}
          className={cn(
            'rounded-xl border shadow-[var(--clm-shadow-sm)] transition-shadow duration-150 hover:shadow-[0_4px_16px_rgb(23_0_102_/_0.06)]',
            compact ? 'px-2.5 py-2 sm:px-3 sm:py-2.5' : 'px-4 py-3.5',
            kpiAccent[item.accent ?? 'default'],
          )}
        >
          <p
            className={cn(
              'font-medium uppercase tracking-[0.06em] text-brand-ink/55',
              compact
                ? 'text-[0.625rem] leading-tight'
                : 'text-[0.6875rem]',
            )}
          >
            {item.label}
          </p>
          <p
            className={cn(
              'clm-kpi-value leading-none tracking-tight',
              compact ? 'mt-1 text-lg sm:text-xl' : 'mt-1.5 text-3xl',
            )}
          >
            {item.value}
          </p>
          {item.hint ? (
            <p className="mt-1.5 text-xs text-brand-ink/50">{item.hint}</p>
          ) : null}
        </div>
      ))}
    </div>
  );
}

type ToolbarProps = {
  search: string;
  onSearchChange: (v: string) => void;
  searchPlaceholder: string;
  statusFilter: string;
  onStatusFilterChange: (v: string) => void;
  statusOptions: { value: string; label: string }[];
  filterAllLabel: string;
  primaryAction?: ReactNode;
  trailing?: ReactNode;
};

export function ProcurementToolbar({
  search,
  onSearchChange,
  searchPlaceholder,
  statusFilter,
  onStatusFilterChange,
  statusOptions,
  filterAllLabel,
  primaryAction,
  trailing,
}: ToolbarProps) {
  const options = [
    { id: '', label: filterAllLabel },
    ...statusOptions.map((o) => ({ id: o.value, label: o.label })),
  ];

  return (
    <div className="flex flex-col gap-2.5 md:flex-row md:items-center md:justify-between md:gap-2">
      <div className="flex min-w-0 flex-1 flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative w-full max-w-md">
          <MagnifyingGlassIcon
            className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-brand-ink/45"
            aria-hidden
          />
          <Input
            type="search"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={searchPlaceholder}
            className={`${umInputClass} clm-search-input w-full ps-9 text-base sm:text-sm shadow-none focus:ring-0 focus:shadow-none`}
            aria-label={searchPlaceholder}
          />
        </div>
        {statusOptions.length > 0 ? (
          <UmSelect
            filter
            value={statusFilter}
            onChange={onStatusFilterChange}
            options={options}
            placeholder={filterAllLabel}
            aria-label={filterAllLabel}
            className="w-full sm:w-44"
          />
        ) : null}
      </div>
      <div className="flex w-full shrink-0 flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center md:justify-end [&_a]:flex [&_a]:w-full [&_button]:w-full sm:[&_a]:w-auto sm:[&_button]:w-auto">
        {primaryAction}
        {trailing}
      </div>
    </div>
  );
}

export function FormSection({
  title,
  description,
  children,
  accent = 'slate',
  actions,
}: {
  title: string;
  description?: string;
  children: ReactNode;
  accent?: ProcurementSegmentAccent;
  actions?: ReactNode;
}) {
  return (
    <ProcurementSegment
      title={title}
      description={description}
      accent={accent}
      actions={actions}
    >
      {children}
    </ProcurementSegment>
  );
}

export function DetailItem({
  label,
  value,
  fullWidth,
}: {
  label: string;
  value: ReactNode;
  fullWidth?: boolean;
}) {
  return (
    <div className={fullWidth ? 'sm:col-span-2 lg:col-span-3' : undefined}>
      <dt className="text-xs font-semibold uppercase tracking-wide text-brand-ink/55">
        {label}
      </dt>
      <dd className="mt-1 text-sm leading-relaxed text-foreground">{value}</dd>
    </div>
  );
}

export function PageLoadingPanel({ message }: { message: string }) {
  return (
    <Card>
      <Card.Content className="flex min-h-[12rem] items-center justify-center py-12 text-sm text-brand-muted">
        {message}
      </Card.Content>
    </Card>
  );
}

export { EmptyState } from '../../../components/empty-state.js';

export function QuickNavCard({
  to,
  params,
  title,
  description,
  accent = 'slate',
}: {
  to: string;
  params?: Record<string, string>;
  title: string;
  description: string;
  accent?: QuickNavAccent;
}) {
  return (
    <Link
      to={to}
      params={params}
      className={cn(
        'group flex items-start justify-between gap-3 rounded-xl border p-4 shadow-sm transition-all hover:shadow-md',
        quickNavAccent[accent],
      )}
    >
      <span className="min-w-0">
        <p className="font-medium text-foreground group-hover:text-primary">
          {title}
        </p>
        <p className="mt-1 text-sm text-brand-ink/70">{description}</p>
      </span>
      <ChevronRightIcon
        className="size-5 shrink-0 text-brand-ink/45 transition group-hover:translate-x-0.5 group-hover:text-primary"
        aria-hidden
      />
    </Link>
  );
}

export function ProgressBar({
  value,
  max,
  label,
}: {
  value: number;
  max: number;
  label: string;
}) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div className="mt-3">
      <div className="mb-1 flex justify-between text-xs text-brand-muted">
        <span>{label}</span>
        <span className="tabular-nums">
          {value}/{max}
        </span>
      </div>
      <div
        className="h-1.5 overflow-hidden rounded-full bg-brand-hover"
        role="progressbar"
        aria-valuenow={value}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-label={label}
      >
        <div
          className="h-full rounded-full bg-primary transition-all duration-300"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
