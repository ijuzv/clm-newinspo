import type { ReactNode } from 'react';
import { useTranslation } from '@clm/language';
import { Card } from '../../form-builder/ui/card.js';
import type { OverviewRow } from '../lib/rfp-overview-fields.js';

function Fact({
  label,
  value,
  wide,
  emphasize,
  html,
}: {
  label: string;
  value: string;
  wide?: boolean;
  emphasize?: OverviewRow['emphasize'];
  html?: boolean;
}) {
  const valueClass =
    emphasize === 'danger'
      ? 'clm-num inline-flex rounded-md bg-danger/10 px-2 py-0.5 text-sm font-semibold text-danger'
      : emphasize === 'warning'
        ? 'clm-num inline-flex rounded-md bg-amber-100 px-2 py-0.5 text-sm font-semibold text-amber-900 dark:bg-amber-900/40 dark:text-amber-200'
        : 'clm-num whitespace-pre-wrap text-sm font-medium text-foreground';
  return (
    <div className={wide ? 'min-w-0 sm:col-span-2 lg:col-span-full' : 'min-w-0'}>
      <dt
        className={
          emphasize === 'danger'
            ? 'text-[10px] font-semibold uppercase tracking-wider text-danger'
            : emphasize === 'warning'
              ? 'text-[10px] font-semibold uppercase tracking-wider text-amber-800 dark:text-amber-300'
              : 'text-[10px] font-semibold uppercase tracking-wider text-brand-ink/55'
        }
      >
        {label}
      </dt>
      <dd className="mt-0.5">
        {html ? (
          <div
            className="text-sm leading-relaxed text-foreground [&_p]:my-1 [&_p:first-child]:mt-0 [&_p:last-child]:mb-0 [&_h1]:my-2 [&_h1]:text-xl [&_h1]:font-bold [&_h1]:leading-tight [&_h2]:my-2 [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:leading-snug [&_h3]:my-1.5 [&_h3]:text-base [&_h3]:font-semibold [&_h3]:leading-snug [&_ul]:my-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:my-2 [&_ol]:list-decimal [&_ol]:pl-5 [&_li]:my-0.5 [&_li_p]:my-0 [&_a]:cursor-pointer [&_a]:text-primary [&_a]:underline [&_strong]:font-bold [&_em]:italic [&_u]:underline [&_s]:line-through [&_mark]:rounded-sm [&_mark]:px-0.5"
            dangerouslySetInnerHTML={{ __html: value }}
          />
        ) : (
          <span className={valueClass}>{value}</span>
        )}
      </dd>
    </div>
  );
}

export function RfpOverviewCard({ rows }: { rows: OverviewRow[] }) {
  const { t } = useTranslation();
  return (
    <Card className="w-full min-w-0 border-brand-border shadow-md">
      <div className="px-3 pt-2.5 pb-1 sm:px-4">
        <h2 className="text-sm font-semibold text-brand-ink/55">
          {t('rfp:sim.overviewTitle')}
        </h2>
      </div>
      <dl className="grid grid-cols-1 gap-x-4 gap-y-3 px-3 pt-1 pb-3 min-[400px]:grid-cols-2 sm:grid-cols-3 sm:px-4 lg:grid-cols-4">
        {rows.map((row) => (
            <Fact
              key={row.key}
              label={row.label}
              value={row.value}
              wide={row.wide}
              emphasize={row.emphasize}
              html={row.html}
            />
        ))}
      </dl>
    </Card>
  );
}

export function RfpDetailsCard({
  title,
  rows,
  className,
  columns = 3,
  headerRight,
}: {
  title: string;
  rows: OverviewRow[];
  className?: string;
  columns?: 1 | 2 | 3;
  headerRight?: ReactNode;
}) {
  const grid =
    columns === 1
      ? 'grid grid-cols-1 gap-x-6 gap-y-3'
      : columns === 2
        ? 'grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2'
        : 'grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-3';
  return (
    <Card className={`border-brand-border shadow-md ${className ?? ''}`}>
      <div className="flex items-center justify-between gap-2 px-4 pt-2.5 pb-1">
        <h2 className="truncate text-sm font-semibold text-brand-ink/55">
          {title}
        </h2>
        {headerRight}
      </div>
      <div className="px-4 pt-1 pb-3">
        <dl className={grid}>
          {rows.map((row) => (
            <Fact
              key={row.key}
              label={row.label}
              value={row.value}
              wide={columns > 1 && row.wide}
              emphasize={row.emphasize}
              html={row.html}
            />
          ))}
        </dl>
      </div>
    </Card>
  );
}
