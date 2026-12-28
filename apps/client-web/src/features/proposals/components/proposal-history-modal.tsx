import { useEffect, useState, type ReactElement } from 'react';
import { ClockIcon } from '@heroicons/react/24/outline';
import { useTranslation } from '@clm/language';
import { RfpSideDrawer } from '../../rfp-management/components/rfp-side-drawer.js';
import { proposalsApi } from '../api/proposals-api.js';
import type { ProposalHistoryItem } from '../api/types.js';
import { formatDateTime } from '../lib/format.js';

interface ProposalHistoryModalProps {
  proposalId: string;
  isOpen: boolean;
  onClose: () => void;
}

function getActionLabel(actionType: string): string {
  return actionType === 'INSERT' ? 'Created' : 'Updated';
}

function statusBadgeClass(status: string): string {
  const key = status.toLowerCase();
  if (key === 'completed' || key === 'approved' || key === 'accepted') {
    return 'border-emerald-200 bg-emerald-50 text-emerald-800';
  }
  if (key === 'rejected' || key === 'declined' || key === 'withdrawn') {
    return 'border-red-200 bg-red-50 text-red-700';
  }
  if (key === 'current' || key === 'in_progress' || key === 'open' || key === 'viewed') {
    return 'border-sky-200 bg-sky-50 text-sky-800';
  }
  return 'border-brand-border bg-brand-hover text-brand-ink/70';
}

export function ProposalHistoryModal({
  proposalId,
  isOpen,
  onClose,
}: ProposalHistoryModalProps): ReactElement {
  const { t } = useTranslation();
  const [history, setHistory] = useState<ProposalHistoryItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    const loadHistory = async () => {
      setLoading(true);
      setError(null);
      try {
        const data = await proposalsApi.getHistory(proposalId);
        setHistory(data);
      } catch (err) {
        setError(err instanceof Error ? err.message : t('proposals:errors.loadFailed'));
      } finally {
        setLoading(false);
      }
    };

    void loadHistory();
  }, [isOpen, proposalId, t]);

  const ordered = [...history].sort((a, b) =>
    (a.historyAt || a.updatedAt).localeCompare(b.historyAt || b.updatedAt),
  );

  return (
    <RfpSideDrawer
      open={isOpen}
      onClose={onClose}
      title={t('proposals:history.title', { defaultValue: 'Proposal history' })}
      size="lg"
    >
      {loading ? (
        <p className="text-sm text-brand-muted">{t('common:loading')}</p>
      ) : null}
      {error ? <p className="text-sm text-danger">{error}</p> : null}
      {!loading && !error && ordered.length === 0 ? (
        <div className="flex min-h-40 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-brand-border bg-clm-surface px-4 text-center">
          <ClockIcon className="h-8 w-8 text-brand-ink/35" aria-hidden />
          <p className="text-sm text-brand-muted">
            {t('proposals:history.empty', { defaultValue: 'No history yet.' })}
          </p>
        </div>
      ) : null}
      {!loading && !error && ordered.length > 0 ? (
        <ol className="relative ms-2 space-y-0 border-s-2 border-sky-200">
          {ordered.map((item, index) => {
            const at = item.historyAt || item.updatedAt;
            const meta: Array<{ label: string; value: string }> = [];
            if (item.userName) {
              meta.push({ label: t('contracts:tooltipActor'), value: item.userName });
            }
            if (item.Vendor) {
              meta.push({ label: t('proposals:list.vendor'), value: item.Vendor });
            }
            if (item.viewedAt) {
              meta.push({
                label: t('proposals:history.viewed', { defaultValue: 'Viewed' }),
                value: formatDateTime(item.viewedAt),
              });
            }
            if (item.respondedAt) {
              meta.push({
                label: t('proposals:history.responded', { defaultValue: 'Responded' }),
                value: formatDateTime(item.respondedAt),
              });
            }
            if (item.declinedAt) {
              meta.push({
                label: t('proposals:history.declined', { defaultValue: 'Declined' }),
                value: formatDateTime(item.declinedAt),
              });
            }
            return (
              <li
                key={`${item.sourceId}-${item.historyAt}-${index}`}
                className="relative ps-5"
              >
                <span className="absolute -start-[7px] top-3 h-3.5 w-3.5 rounded-full border-2 border-white bg-sky-500 shadow-sm" />
                <article
                  className={`mb-4 rounded-xl border border-brand-border bg-clm-surface px-4 py-3 shadow-sm ${
                    index === ordered.length - 1 ? 'mb-0' : ''
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold text-foreground">
                        {getActionLabel(item.actionType)}
                      </p>
                      {item.status ? (
                        <span
                          className={`inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase ${statusBadgeClass(item.status)}`}
                        >
                          {item.status.replace(/_/g, ' ')}
                        </span>
                      ) : null}
                    </div>
                    <time className="text-[11px] font-medium text-brand-muted">
                      {formatDateTime(at)}
                    </time>
                  </div>
                  {meta.length > 0 ? (
                    <dl className="mt-2 space-y-1 border-t border-brand-border pt-2">
                      {meta.map((row) => (
                        <div
                          key={row.label}
                          className="flex items-baseline justify-between gap-2 text-xs"
                        >
                          <dt className="shrink-0 font-medium text-brand-muted">
                            {row.label}
                          </dt>
                          <dd className="min-w-0 text-end font-semibold text-foreground">
                            {row.value}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  ) : null}
                  {item.declineReason?.trim() ? (
                    <p className="mt-2 rounded-lg bg-brand-hover px-2.5 py-1.5 text-xs leading-relaxed text-brand-ink/80">
                      {item.declineReason.trim()}
                    </p>
                  ) : null}
                </article>
              </li>
            );
          })}
        </ol>
      ) : null}
    </RfpSideDrawer>
  );
}
