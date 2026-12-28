import { useTranslation } from '@clm/language';
import { formatAppDate } from '../../../../lib/datetime/format-app-date.js';
import { RfpStatusBadge } from '../rfp-badges.js';
import { rfpDesignDetail } from '../../lib/rfp-design-mock.js';
import type { RfpListItem } from '../../lib/types.js';
import { money, rowTitle } from './rfp-design-shared.js';

export function RfpDesignSplit({
  rows,
  selectedId,
  onOpen,
}: {
  rows: RfpListItem[];
  selectedId: string;
  onOpen: (id: string) => void;
}) {
  const { t } = useTranslation();
  const detail = rfpDesignDetail(selectedId);
  return (
    <div className="grid min-h-0 flex-1 gap-3 overflow-hidden lg:grid-cols-[20rem_minmax(0,1fr)]">
      <aside className="min-h-0 overflow-y-auto rounded-2xl border border-brand-border bg-clm-surface p-2 scrollbar-none">
        {rows.map((row) => {
          const active = row.id === selectedId;
          return (
            <button
              key={row.id}
              type="button"
              onClick={() => onOpen(row.id)}
              className={`mb-1 w-full rounded-xl px-3 py-2.5 text-start ${
                active ? 'bg-brand/10' : 'hover:bg-brand-hover'
              }`}
            >
              <span className="block truncate text-sm font-medium text-brand-ink">
                {rowTitle(row)}
              </span>
              <span className="mt-1 flex items-center justify-between gap-2">
                <span className="truncate text-xs text-brand-muted">
                  {row.rfpNumber}
                </span>
                <RfpStatusBadge status={row.status} />
              </span>
            </button>
          );
        })}
      </aside>
      <section className="min-h-0 overflow-y-auto rounded-2xl border border-brand-border bg-clm-surface p-4 scrollbar-none">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-xl font-semibold text-brand-ink">
            {detail.summary.rfpName}
          </h2>
          <RfpStatusBadge status={detail.status} />
        </div>
        <p className="mt-1 text-sm text-brand-muted">
          {detail.rfpNumber} · {detail.summary.department} ·{' '}
          {detail.summary.requesterName}
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <Mini label={t('rfp:designPreview.budget')} value={money(detail.summary.maximumBudget, detail.summary.currency)} />
          <Mini
            label={t('rfp:designPreview.timeline')}
            value={formatAppDate(detail.timeline.submissionDeadline)}
          />
          <Mini
            label={t('rfp:designPreview.submitted')}
            value={String(detail.vendorSummary.proposalsSubmitted)}
          />
        </div>
        <p className="mt-4 text-sm leading-6 text-brand-ink">
          {detail.summary.description}
        </p>
        <h3 className="mt-5 text-sm font-semibold text-brand-ink">
          {t('rfp:designPreview.proposals')}
        </h3>
        <div className="mt-2 divide-y divide-brand-border">
          {detail.proposals.map((proposal) => (
            <div
              key={proposal.id}
              className="flex items-center justify-between gap-2 py-2 text-sm"
            >
              <span>{proposal.name}</span>
              <span className="text-brand-muted">
                {money(proposal.proposalAmount, detail.summary.currency)} ·{' '}
                {proposal.myScore ?? '—'}
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

function Mini({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-brand-hover px-3 py-2">
      <p className="text-xs text-brand-muted">{label}</p>
      <p className="mt-1 text-sm font-semibold text-brand-ink">{value}</p>
    </div>
  );
}
