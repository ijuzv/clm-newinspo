import type { ComponentType, ReactNode, SVGProps } from 'react';
import {
  CalendarDaysIcon,
  InformationCircleIcon,
} from '@heroicons/react/24/outline';
import { Tooltip } from '@heroui/react';
import { useTranslation } from '@clm/language';
import { cn } from '../../form-builder/lib/utils.js';
import { UmSelect } from '../../user-management/components/shared/um-select.js';
import type { DashboardRangeDays } from '../api/types.js';

export const RANGE_OPTIONS: DashboardRangeDays[] = [7, 30, 90, 365];

export function DashboardRangeSelect({
  value,
  onChange,
  disabled,
}: {
  value: DashboardRangeDays;
  onChange: (days: DashboardRangeDays) => void;
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <label className="flex min-w-0 items-center gap-2">
      <span className="hidden text-xs font-medium text-brand-ink/55 sm:inline">
        {t('dashboard:period')}
      </span>
      <span className="relative min-w-0">
        <CalendarDaysIcon
          className="pointer-events-none absolute start-3 top-1/2 z-10 size-4 -translate-y-1/2 text-brand-ink/45"
          aria-hidden
        />
        <UmSelect
          filter
          aria-label={t('dashboard:period')}
          value={String(value)}
          disabled={disabled}
          onChange={(next) => onChange(Number(next) as DashboardRangeDays)}
          options={RANGE_OPTIONS.map((opt) => ({
            id: String(opt),
            label: t(`dashboard:range${opt}`),
          }))}
          className="!w-56 !ps-9"
        />
      </span>
    </label>
  );
}

export function InfoHint({ text }: { text?: string }) {
  if (!text) return null;
  return (
    <Tooltip delay={0} closeDelay={0}>
      <Tooltip.Trigger
        className="inline-flex size-4 shrink-0 items-center justify-center rounded text-brand-ink/40 hover:text-brand-ink/70"
        aria-label={text}
      >
        <InformationCircleIcon className="size-3.5" aria-hidden />
      </Tooltip.Trigger>
      <Tooltip.Content
        showArrow
        placement="top"
        className="max-w-xs text-sm break-normal whitespace-normal [overflow-wrap:normal] [word-break:normal]"
      >
        <Tooltip.Arrow />
        {text}
      </Tooltip.Content>
    </Tooltip>
  );
}

export function MetricTile({
  label,
  value,
  hint,
  explain,
  icon: Icon,
  tone = 'default',
}: {
  label: string;
  value: string | number;
  hint?: string;
  explain?: string;
  icon?: ComponentType<SVGProps<SVGSVGElement>>;
  tone?: 'default' | 'success' | 'warning' | 'danger' | 'info';
}) {
  const valueTone = {
    default: 'text-brand-ink',
    success: 'text-emerald-700 dark:text-emerald-300',
    warning: 'text-amber-800 dark:text-amber-300',
    danger: 'text-rose-700 dark:text-rose-300',
    info: 'text-indigo-700 dark:text-indigo-300',
  } as const;

  return (
    <div className="flex min-w-0 items-start gap-3 rounded-xl border border-brand-border bg-clm-surface px-3.5 py-3 shadow-[var(--clm-shadow-sm)]">
      {Icon ? (
        <span className="mt-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-lg bg-brand/10 text-brand">
          <Icon className="size-4" aria-hidden />
        </span>
      ) : null}
      <div className="min-w-0">
        <div className="flex items-center gap-1 text-[0.6875rem] font-medium uppercase tracking-[0.06em] text-brand-ink/55">
          <span className="truncate">{label}</span>
          <InfoHint text={explain} />
        </div>
        <p
          className={cn(
            'mt-0.5 text-xl font-semibold tabular-nums tracking-tight',
            valueTone[tone],
          )}
        >
          {typeof value === 'number' ? value.toLocaleString() : value}
        </p>
        {hint ? (
          <p className="mt-0.5 text-xs text-brand-ink/50">{hint}</p>
        ) : null}
      </div>
    </div>
  );
}

export function ChartPanel({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-[20rem] min-w-0 flex-col rounded-xl border border-brand-border bg-clm-surface p-4 shadow-[var(--clm-shadow-sm)]">
      <div className="mb-3 flex items-center gap-1.5">
        <h3 className="text-sm font-semibold text-foreground">{title}</h3>
        <InfoHint text={hint} />
      </div>
      <div className="min-h-0 flex-1">{children}</div>
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <div className="space-y-5" aria-hidden>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {Array.from({ length: 5 }).map((_, i) => (
          <div
            key={i}
            className="h-[4.75rem] animate-pulse rounded-xl border border-brand-border bg-brand-hover/70"
          />
        ))}
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        <div className="h-72 animate-pulse rounded-xl border border-brand-border bg-brand-hover/70" />
        <div className="h-72 animate-pulse rounded-xl border border-brand-border bg-brand-hover/70" />
      </div>
    </div>
  );
}
