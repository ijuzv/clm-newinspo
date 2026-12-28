import { useMemo, useState } from 'react';
import { useTranslation } from '@clm/language';
import {
  ClipboardDocumentCheckIcon,
  ClockIcon,
  DocumentTextIcon,
  ExclamationTriangleIcon,
  PencilSquareIcon,
  ScaleIcon,
} from '@heroicons/react/24/outline';
import { formatAppDate } from '../../../../lib/datetime/format-app-date.js';
import { RfpStatusBadge } from '../rfp-badges.js';
import type { RfpListItem } from '../../lib/types.js';
import {
  daysUntil,
  inboxWhy,
  needsDecision,
  rowTitle,
  Stat,
} from './rfp-design-shared.js';

type Filter = 'all' | 'needs' | 'overdue' | 'evaluating' | 'open';

export function RfpDesignPactwatch({
  rows,
  onOpen,
}: {
  rows: RfpListItem[];
  onOpen: (id: string) => void;
}) {
  const { t } = useTranslation();
  const [filter, setFilter] = useState<Filter>('all');
  const ranked = useMemo(
    () =>
      [...rows].sort((a, b) => {
        const da = daysUntil(a.submissionDeadline) ?? 999;
        const db = daysUntil(b.submissionDeadline) ?? 999;
        return da - db;
      }),
    [rows],
  );
  const visible = ranked.filter((row) => matchesFilter(row, filter));
  const attention = visible.filter(needsDecision);
  const rest = visible.filter((row) => !needsDecision(row));
  const decisionCount = ranked.filter(needsDecision).length;
  const dueSoon = rows.filter((row) => {
    const days = daysUntil(row.submissionDeadline);
    return days != null && days >= 0 && days <= 10;
  }).length;
  const overdue = rows.filter((row) => {
    const days = daysUntil(row.submissionDeadline);
    return days != null && days < 0 && !/award|cancel|closed/i.test(row.status);
  }).length;
  const upcoming = ranked
    .filter((row) => {
      const days = daysUntil(row.submissionDeadline);
      return days != null && days >= 0 && days <= 30;
    })
    .slice(0, 5);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto scrollbar-none">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-semibold text-brand-ink">
            {t('rfp:designPreview.needsDecision')}
          </h2>
          <p className="mt-1 text-sm text-brand-muted">
            {t('rfp:designPreview.decisionCount', {
              defaultValue:
                '{{count}} RFPs need a decision. Everything else is on track.',
              count: decisionCount,
            })}
          </p>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat
          label={t('rfp:designPreview.needsAction', {
            defaultValue: 'Needs action',
          })}
          value={decisionCount}
          hint={t('rfp:designPreview.needsActionHint', {
            defaultValue: 'Approvals, scores, overdue',
          })}
          tone="rose"
        />
        <Stat
          label={t('rfp:designPreview.dueSoon')}
          value={dueSoon}
          hint={t('rfp:designPreview.dueSoonHint', {
            defaultValue: 'Closes in 10 days',
          })}
          tone="amber"
        />
        <Stat
          label={t('rfp:designPreview.evaluating')}
          value={count(rows, /evaluat/)}
          hint={t('rfp:designPreview.evaluatingHint', {
            defaultValue: 'Waiting on scores',
          })}
          tone="violet"
        />
        <Stat
          label={t('rfp:designPreview.awarded')}
          value={count(rows, /award/)}
          hint={t('rfp:designPreview.awardedHint', {
            defaultValue: 'Ready for contract',
          })}
          tone="emerald"
        />
      </div>

      <div className="flex flex-wrap gap-1.5">
        {(
          [
            ['all', t('rfp:designPreview.filterAll', { defaultValue: 'All' })],
            [
              'needs',
              t('rfp:designPreview.needsAction', { defaultValue: 'Needs action' }),
            ],
            [
              'overdue',
              t('rfp:designPreview.filterOverdue', { defaultValue: 'Overdue' }),
            ],
            ['evaluating', t('rfp:designPreview.evaluating')],
            ['open', t('rfp:designPreview.openRfps')],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setFilter(id)}
            className={`rounded-full px-3 py-1.5 text-sm ${
              filter === id
                ? 'bg-brand text-white'
                : 'border border-brand-border bg-clm-surface text-brand-ink'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="grid min-h-0 gap-4 xl:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="flex flex-col gap-4">
          <InboxSection
            title={t('rfp:designPreview.needsAttention', {
              defaultValue: 'Needs attention',
            })}
            hint={t('rfp:designPreview.needsDecisionHint')}
            count={attention.length}
            rows={attention}
            onOpen={onOpen}
            empty={t('rfp:designPreview.noAttention', {
              defaultValue: 'Nothing in this filter needs a decision.',
            })}
          />
          {rest.length ? (
            <InboxSection
              title={t('rfp:designPreview.onTrack', {
                defaultValue: 'On track',
              })}
              hint={t('rfp:designPreview.onTrackHint', {
                defaultValue: 'Open the RFP if you need the full record.',
              })}
              count={rest.length}
              rows={rest}
              onOpen={onOpen}
            />
          ) : null}
        </div>

        <aside className="flex flex-col gap-4">
          <section className="rounded-2xl border border-brand-border bg-clm-surface p-4">
            <h3 className="text-sm font-semibold text-brand-ink">
              {t('rfp:designPreview.next30Days', {
                defaultValue: 'Next 30 days',
              })}
            </h3>
            <p className="mt-1 text-xs text-brand-muted">
              {t('rfp:designPreview.next30DaysHint', {
                defaultValue: '{{count}} submission deadlines coming up.',
                count: upcoming.length,
              })}
            </p>
            <ol className="mt-4 space-y-4">
              {upcoming.map((row) => {
                const days = daysUntil(row.submissionDeadline);
                return (
                  <li key={row.id}>
                    <button
                      type="button"
                      onClick={() => onOpen(row.id)}
                      className="flex w-full items-start gap-3 text-start"
                    >
                      <span
                        className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                          days != null && days <= 5 ? 'bg-rose-500' : 'bg-brand'
                        }`}
                      />
                      <span className="min-w-0">
                        <span className="block text-sm font-medium text-brand-ink">
                          {formatAppDate(row.submissionDeadline)}
                          {days != null
                            ? ` · ${t('rfp:designPreview.daysLeft', { count: days })}`
                            : ''}
                        </span>
                        <span className="mt-0.5 block truncate text-xs text-brand-muted">
                          {rowTitle(row)}
                        </span>
                        <span className="block truncate text-xs text-brand-muted">
                          {row.requesterName}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </section>
          {overdue ? (
            <section className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-950">
              {t('rfp:designPreview.overdueBanner', {
                defaultValue: '{{count}} RFPs are past the submission deadline.',
                count: overdue,
              })}
            </section>
          ) : null}
        </aside>
      </div>
    </div>
  );
}

function InboxSection({
  title,
  hint,
  count,
  rows,
  onOpen,
  empty,
}: {
  title: string;
  hint: string;
  count: number;
  rows: RfpListItem[];
  onOpen: (id: string) => void;
  empty?: string;
}) {
  return (
    <section className="rounded-2xl border border-brand-border bg-clm-surface p-2">
      <div className="flex items-start justify-between gap-3 px-3 py-2">
        <div>
          <h3 className="text-sm font-semibold text-brand-ink">
            {title}{' '}
            <span className="font-normal text-brand-muted">{count}</span>
          </h3>
          <p className="text-xs text-brand-muted">{hint}</p>
        </div>
      </div>
      {rows.length ? (
        rows.map((row) => (
          <InboxRow key={row.id} row={row} onOpen={onOpen} />
        ))
      ) : (
        <p className="px-3 py-4 text-sm text-brand-muted">{empty}</p>
      )}
    </section>
  );
}

function InboxRow({
  row,
  onOpen,
}: {
  row: RfpListItem;
  onOpen: (id: string) => void;
}) {
  const { t } = useTranslation();
  const days = daysUntil(row.submissionDeadline);
  const Icon = rowIcon(row);
  const tone = rowTone(row, days);
  return (
    <button
      type="button"
      onClick={() => onOpen(row.id)}
      className="flex w-full items-start gap-3 rounded-xl px-3 py-3 text-start hover:bg-brand-hover"
    >
      <span
        className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${tone.icon}`}
      >
        <Icon className="h-4 w-4" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-2">
          <span className="font-medium text-brand-ink">{rowTitle(row)}</span>
          <RfpStatusBadge status={row.status} />
        </span>
        <span className="mt-0.5 block text-sm text-brand-muted">
          {inboxWhy(row, t)}
        </span>
        <span className="mt-1 block text-xs text-brand-muted">
          {row.rfpNumber} · {row.department} · {row.requesterName}
        </span>
      </span>
      {days != null && !(/award|cancel|closed/i.test(row.status) && days < 0) ? (
        <span
          className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${tone.chip}`}
        >
          {days < 0
            ? t('rfp:designPreview.overdue', { count: Math.abs(days) })
            : t('rfp:designPreview.daysLeft', { count: days })}
        </span>
      ) : null}
    </button>
  );
}

function matchesFilter(row: RfpListItem, filter: Filter): boolean {
  if (filter === 'all') return true;
  if (filter === 'needs') return needsDecision(row);
  if (filter === 'evaluating') return /evaluat/i.test(row.status);
  if (filter === 'open') return /open|published/i.test(row.status);
  const days = daysUntil(row.submissionDeadline);
  return days != null && days < 0 && !/award|cancel|closed/i.test(row.status);
}

function count(rows: RfpListItem[], pattern: RegExp): number {
  return rows.filter((row) => pattern.test(row.status)).length;
}

function rowIcon(row: RfpListItem) {
  if (/pending/i.test(row.status)) return ClipboardDocumentCheckIcon;
  if (/refer|draft/i.test(row.status)) return PencilSquareIcon;
  if (/evaluat/i.test(row.status)) return ScaleIcon;
  if (/no_proposals/i.test(row.status)) return ExclamationTriangleIcon;
  if (/award/i.test(row.status)) return DocumentTextIcon;
  return ClockIcon;
}

function rowTone(row: RfpListItem, days: number | null) {
  if (/no_proposals/i.test(row.status) || (days != null && days < 0)) {
    return {
      icon: 'bg-rose-50 text-rose-700',
      chip: 'bg-rose-50 text-rose-700',
    };
  }
  if (/pending|refer/i.test(row.status) || (days != null && days <= 5)) {
    return {
      icon: 'bg-amber-50 text-amber-800',
      chip: 'bg-amber-50 text-amber-800',
    };
  }
  if (/evaluat/i.test(row.status)) {
    return {
      icon: 'bg-violet-50 text-violet-800',
      chip: 'bg-violet-50 text-violet-800',
    };
  }
  if (/award/i.test(row.status)) {
    return {
      icon: 'bg-emerald-50 text-emerald-800',
      chip: 'bg-emerald-50 text-emerald-800',
    };
  }
  return {
    icon: 'bg-brand-hover text-brand',
    chip: 'bg-brand-hover text-brand-ink',
  };
}
