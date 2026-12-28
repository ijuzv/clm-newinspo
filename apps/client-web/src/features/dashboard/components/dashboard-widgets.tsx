import { useState, type ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import { ChevronDownIcon, ChevronUpIcon } from '@heroicons/react/24/outline';
import { Card, Surface } from '@heroui/react';
import { useTranslation } from '@clm/language';
import { workflowStatusTone } from '../../contract-management/lib/contract-status.js';
import { cn } from '../../form-builder/lib/utils.js';
import { formatAppDate } from '../../../lib/datetime/format-app-date.js';

export const CARD_PREVIEW_LIMIT = 6;

export const KPI_TONES = [
  'bg-[#EEF2FF]/70 border-brand-border',
  'bg-emerald-50/50 border-brand-border',
  'bg-amber-50/45 border-brand-border',
  'bg-[#F5F3FF]/70 border-brand-border',
  'bg-sky-50/50 border-brand-border',
  'bg-rose-50/45 border-brand-border',
  'bg-teal-50/45 border-brand-border',
  'bg-orange-50/45 border-brand-border',
] as const;

export function KpiCard({
  label,
  value,
  hint,
  tone,
  to,
}: {
  label: string;
  value: string | number;
  hint?: string;
  tone: string;
  to?: string;
}) {
  const body = (
    <>
      <p className="text-xs font-medium uppercase tracking-[0.06em] text-brand-ink/55">
        {label}
      </p>
      <p className="clm-kpi-value mt-1.5 text-3xl tracking-tight tabular-nums">
        {typeof value === 'number' ? value.toLocaleString() : value}
      </p>
      {hint ? (
        <p className="mt-1.5 text-xs leading-snug text-brand-ink/50">{hint}</p>
      ) : null}
    </>
  );

  return (
    <Surface
      className={cn(
        'clm-card-pad rounded-xl border shadow-[var(--clm-shadow-sm)] transition-shadow duration-150 hover:shadow-[0_4px_16px_rgb(23_0_102_/_0.06)]',
        tone,
        to && 'cursor-pointer',
      )}
    >
      {to ? (
        <Link to={to} className="block text-inherit no-underline">
          {body}
        </Link>
      ) : (
        body
      )}
    </Surface>
  );
}

export function ModuleTile({
  to,
  title,
  value,
  hint,
  accent,
}: {
  to: string;
  title: string;
  value: string | number;
  hint: string;
  accent: string;
}) {
  return (
    <Link
      to={to}
      className={cn(
        'flex flex-col rounded-xl border px-4 py-3.5 text-inherit no-underline shadow-[var(--clm-shadow-sm)] transition-shadow duration-150 hover:shadow-[0_4px_16px_rgb(23_0_102_/_0.06)]',
        accent,
      )}
    >
      <p className="text-[0.6875rem] font-medium uppercase tracking-[0.06em] text-brand-ink/55">
        {title}
      </p>
      <p className="mt-1.5 text-2xl font-semibold tabular-nums tracking-tight">
        {typeof value === 'number' ? value.toLocaleString() : value}
      </p>
      <p className="mt-1 text-xs text-brand-ink/50">{hint}</p>
    </Link>
  );
}

export function StatusPill({ status }: { status: string }) {
  const tone = workflowStatusTone(status);
  return (
    <span
      className={`inline-flex max-w-full shrink-0 items-center truncate rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize leading-none ${tone.badge}`}
      title={status}
    >
      {status.replace(/_/g, ' ')}
    </span>
  );
}

export function ExpandableCardPair({
  left,
  right,
}: {
  left: {
    title: string;
    description: string;
    content: (
      expanded: boolean,
      onExpandedChange: (next: boolean) => void,
    ) => ReactNode;
  };
  right: {
    title: string;
    description: string;
    content: (
      expanded: boolean,
      onExpandedChange: (next: boolean) => void,
    ) => ReactNode;
  };
}) {
  const [leftExpanded, setLeftExpanded] = useState(false);
  const [rightExpanded, setRightExpanded] = useState(false);
  const anyExpanded = leftExpanded || rightExpanded;

  return (
    <div
      className={`grid gap-4 xl:grid-cols-2 ${anyExpanded ? 'items-start' : 'items-stretch'}`}
    >
      <Card className={`clm-surface-card ${anyExpanded ? '' : 'h-full'}`}>
        <Card.Header>
          <Card.Title className="clm-section-title text-xl">
            {left.title}
          </Card.Title>
          <Card.Description className="text-brand-ink/55">
            {left.description}
          </Card.Description>
        </Card.Header>
        <Card.Content>
          {left.content(leftExpanded, setLeftExpanded)}
        </Card.Content>
      </Card>

      <Card className={`clm-surface-card ${anyExpanded ? '' : 'h-full'}`}>
        <Card.Header>
          <Card.Title className="clm-section-title text-xl">
            {right.title}
          </Card.Title>
          <Card.Description className="text-brand-ink/55">
            {right.description}
          </Card.Description>
        </Card.Header>
        <Card.Content>
          {right.content(rightExpanded, setRightExpanded)}
        </Card.Content>
      </Card>
    </div>
  );
}

export function StatusBars({
  rows,
  empty,
  expanded,
  onExpandedChange,
}: {
  rows: { status: string; count: number }[];
  empty: string;
  expanded: boolean;
  onExpandedChange: (next: boolean) => void;
}) {
  const { t } = useTranslation();

  if (rows.length === 0) {
    return <p className="text-brand-muted text-sm">{empty}</p>;
  }
  const max = Math.max(...rows.map((r) => r.count), 1);
  const visible = expanded ? rows : rows.slice(0, CARD_PREVIEW_LIMIT);

  return (
    <div>
      <ul className="space-y-3">
        {visible.map((row) => (
          <li key={row.status}>
            <div className="mb-1 flex justify-between text-sm">
              <span className="capitalize">{row.status.replace(/_/g, ' ')}</span>
              <span className="tabular-nums text-brand-muted">{row.count}</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-brand-hover">
              <div
                className="h-full rounded-full bg-brand"
                style={{ width: `${(row.count / max) * 100}%` }}
              />
            </div>
          </li>
        ))}
      </ul>
      <ShowMoreToggle
        expanded={expanded}
        hiddenCount={rows.length - CARD_PREVIEW_LIMIT}
        moreLabel={t('dashboard:showMore')}
        lessLabel={t('dashboard:showLess')}
        onToggle={() => onExpandedChange(!expanded)}
      />
    </div>
  );
}

export function BottleneckBars({
  rows,
  empty,
  daysLabel,
  expanded,
  onExpandedChange,
}: {
  rows: { levelLabel: string; avgDays: number; count: number }[];
  empty: string;
  daysLabel: string;
  expanded: boolean;
  onExpandedChange: (next: boolean) => void;
}) {
  const { t } = useTranslation();

  if (rows.length === 0) {
    return <p className="text-brand-muted text-sm">{empty}</p>;
  }
  const max = Math.max(...rows.map((r) => r.avgDays), 1);
  const visible = expanded ? rows : rows.slice(0, CARD_PREVIEW_LIMIT);

  return (
    <div>
      <ul className="space-y-3">
        {visible.map((row) => (
          <li key={row.levelLabel}>
            <div className="mb-1 flex justify-between text-sm">
              <span>{row.levelLabel}</span>
              <span className="tabular-nums text-brand-muted">
                {row.avgDays} {daysLabel} · {row.count}
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-brand-hover">
              <div
                className="h-full rounded-full bg-[#3200B4]"
                style={{ width: `${(row.avgDays / max) * 100}%` }}
              />
            </div>
          </li>
        ))}
      </ul>
      <ShowMoreToggle
        expanded={expanded}
        hiddenCount={rows.length - CARD_PREVIEW_LIMIT}
        moreLabel={t('dashboard:showMore')}
        lessLabel={t('dashboard:showLess')}
        onToggle={() => onExpandedChange(!expanded)}
      />
    </div>
  );
}

function ShowMoreToggle({
  expanded,
  hiddenCount,
  moreLabel,
  lessLabel,
  onToggle,
}: {
  expanded: boolean;
  hiddenCount: number;
  moreLabel: string;
  lessLabel: string;
  onToggle: () => void;
}) {
  if (hiddenCount <= 0) return null;
  const Icon = expanded ? ChevronUpIcon : ChevronDownIcon;
  return (
    <div className="mt-3 flex justify-center">
      <button
        type="button"
        className="inline-flex cursor-pointer items-center gap-1 bg-transparent px-2 py-1 text-sm font-medium text-sky-700 hover:text-sky-900"
        onClick={onToggle}
      >
        {expanded ? lessLabel : moreLabel}
        <Icon className="h-4 w-4" aria-hidden />
      </button>
    </div>
  );
}

export function SimpleTable({
  headers,
  rows,
}: {
  headers: string[];
  rows: ReactNode[][];
}) {
  return (
    <div className="clm-scroll-table max-h-full rounded-xl border border-brand-border scrollbar-none">
      <table className="text-start text-sm">
        <thead>
          <tr className="border-b border-brand-border bg-brand-hover/80">
            {headers.map((h) => (
              <th
                key={h}
                className="px-3 py-2.5 text-start text-[0.6875rem] font-semibold uppercase tracking-[0.06em] text-brand-ink/55"
              >
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((cells, i) => (
            <tr
              key={i}
              className="border-b border-brand-border last:border-b-0 transition-colors hover:bg-brand-hover/70"
            >
              {cells.map((cell, j) => (
                <td
                  key={j}
                  className="max-w-[14rem] px-3 py-2.5 align-middle break-words"
                >
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function formatDate(iso: string, _locale: string) {
  return formatAppDate(iso);
}

export function formatCompact(value: number, locale: string) {
  return new Intl.NumberFormat(locale, {
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(value);
}
