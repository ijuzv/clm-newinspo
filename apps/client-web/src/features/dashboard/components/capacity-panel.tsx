import type { ComponentType, SVGProps } from 'react';
import { useTranslation } from '@clm/language';
import { cn } from '../../form-builder/lib/utils.js';
import { InfoHint } from './dashboard-shell.js';

type CapacityPanelProps = {
  title: string;
  hint: string;
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  total: number;
  used: number;
  available: number;
  /** Unit under values (e.g. GB). Omit for seat counts. */
  unit?: string;
  /** Visual accent so Storage vs Users read as different groups. */
  tone?: 'storage' | 'users';
};

function usagePercent(total: number, used: number): number {
  if (!Number.isFinite(total) || total <= 0) return 0;
  if (!Number.isFinite(used) || used <= 0) return 0;
  return Math.min(100, Math.round((used / total) * 100));
}

function formatValue(n: number): string {
  return Number.isFinite(n) ? n.toLocaleString() : '0';
}

/**
 * Cohesive capacity card (Storage / Users) — distinct from dashboard MetricTiles.
 * One panel with header, usage bar, and Total / Used / Available columns.
 */
export function CapacityPanel({
  title,
  hint,
  icon: Icon,
  total,
  used,
  available,
  unit,
  tone = 'storage',
}: CapacityPanelProps) {
  const { t } = useTranslation();
  const pct = usagePercent(total, used);
  const nearlyFull = pct >= 90;
  const mid = pct >= 60 && pct < 90;

  const shell =
    tone === 'storage'
      ? 'border-indigo-200/70 bg-gradient-to-br from-indigo-50/80 via-clm-surface to-clm-surface dark:border-indigo-900/60 dark:from-indigo-950/40'
      : 'border-violet-200/70 bg-gradient-to-br from-violet-50/80 via-clm-surface to-clm-surface dark:border-violet-900/60 dark:from-violet-950/40';

  const iconShell =
    tone === 'storage'
      ? 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
      : 'bg-violet-500/15 text-violet-700 dark:text-violet-300';

  const barFill = nearlyFull
    ? 'bg-rose-500'
    : mid
      ? 'bg-amber-500'
      : tone === 'storage'
        ? 'bg-indigo-500'
        : 'bg-violet-500';

  const stats = [
    {
      key: 'total',
      label: t('dashboard:capacity.total'),
      value: total,
      cell: 'bg-clm-surface/70 dark:bg-brand-hover/40',
    },
    {
      key: 'used',
      label: t('dashboard:capacity.used'),
      value: used,
      cell: 'bg-clm-surface/70 dark:bg-brand-hover/40',
    },
    {
      key: 'available',
      label: t('dashboard:capacity.available'),
      value: available,
      cell: 'bg-emerald-50/90 dark:bg-emerald-950/35',
    },
  ] as const;

  return (
    <div
      className={cn(
        'flex min-w-0 flex-col rounded-2xl border p-4 shadow-[var(--clm-shadow-sm)] sm:p-5',
        shell,
      )}
    >
      <div className="flex items-start gap-3">
        <span
          className={cn(
            'inline-flex size-10 shrink-0 items-center justify-center rounded-xl',
            iconShell,
          )}
        >
          <Icon className="size-5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <h4 className="flex items-center gap-1.5 text-base font-semibold text-foreground">
              {title}
              <InfoHint text={hint} />
            </h4>
            <p className="text-xs font-medium tabular-nums text-brand-ink/55">
              {pct}% {t('dashboard:capacity.used')}
            </p>
          </div>
        </div>
      </div>

      <div
        className="mt-4 h-2 w-full overflow-hidden rounded-full bg-brand-ink/10"
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`${title} ${pct}%`}
      >
        <div
          className={cn('h-full rounded-full transition-[width] duration-300', barFill)}
          style={{ width: `${pct}%` }}
        />
      </div>

      <div className="mt-4 grid grid-cols-3 gap-2">
        {stats.map((s) => (
          <div
            key={s.key}
            className={cn(
              'flex min-w-0 flex-col rounded-xl border border-brand-border/70 px-2.5 py-2.5 text-center sm:px-3 sm:text-start',
              s.cell,
            )}
          >
            <span className="inline-flex items-center justify-center gap-1 text-[0.65rem] font-semibold uppercase tracking-[0.08em] text-brand-ink/50 sm:justify-start">
              {s.label}
              <InfoHint
                text={t(`dashboard:explain.capacity${s.key === 'total' ? 'Total' : s.key === 'used' ? 'Used' : 'Available'}`)}
              />
            </span>
            <span className="mt-1 text-xl font-semibold tabular-nums tracking-tight text-foreground sm:text-2xl">
              {formatValue(s.value)}
            </span>
            {unit ? (
              <span className="mt-0.5 text-[0.7rem] font-medium text-brand-ink/45">
                {unit}
              </span>
            ) : null}
          </div>
        ))}
      </div>
    </div>
  );
}
