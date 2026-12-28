import { useMemo, useState } from 'react';
import { useTranslation } from '@clm/language';
import { Card } from '@heroui/react';
import { UmSelect } from '../../user-management/components/shared/um-select.js';
import { SentimentBadge } from '../../vendor-sentiment/components/SentimentBadge.js';
import type { VendorFeedbackEntry } from '../lib/types.js';
import { FeedbackEntryDrawer } from './feedback-entry-drawer.js';

export function FeedbackListTable({
  entries,
  embedded = false,
}: {
  entries: VendorFeedbackEntry[];
  /** Omit outer card when wrapped in ProcurementSegment */
  embedded?: boolean;
}) {
  const { t } = useTranslation();
  const [vendorFilter, setVendorFilter] = useState('');
  const [selected, setSelected] = useState<VendorFeedbackEntry | null>(null);

  const vendorOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const e of entries) map.set(e.vendorId, e.vendorName);
    return [
      { id: '', label: t('vendorFeedback:filters.allVendors') },
      ...[...map.entries()].map(([id, label]) => ({ id, label })),
    ];
  }, [entries, t]);

  const filtered = useMemo(() => {
    if (!vendorFilter) return entries;
    return entries.filter((e) => e.vendorId === vendorFilter);
  }, [entries, vendorFilter]);

  const filterRow = !embedded ? (
    <div className="w-full max-w-xs">
      <UmSelect
        value={vendorFilter}
        onChange={setVendorFilter}
        options={vendorOptions}
        placeholder={t('vendorFeedback:filters.vendor')}
      />
    </div>
  ) : null;

  const table = (
    <div className="clm-scroll-table max-h-full rounded-lg border border-brand-border">
      <table className="min-w-[40rem] text-sm">
        <thead className="border-b border-brand-border text-left text-[0.6875rem] uppercase tracking-wide text-brand-muted">
          <tr>
            <th className="px-4 py-2">{t('vendorFeedback:table.vendor')}</th>
            <th className="px-4 py-2">{t('vendorFeedback:table.reviewer')}</th>
            <th className="px-4 py-2">{t('vendorFeedback:table.sentiment')}</th>
            <th className="px-4 py-2">{t('vendorFeedback:table.comment')}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-brand-border">
          {filtered.map((row) => (
            <tr
              key={row.id}
              className="cursor-pointer align-top hover:bg-brand-hover/50"
              onClick={() => setSelected(row)}
            >
              <td className="px-4 py-3">
                <p className="font-medium text-foreground">{row.vendorName}</p>
                <p className="text-xs text-brand-muted">
                  {row.contractReference}
                </p>
              </td>
              <td className="px-4 py-3">
                <p>{row.reviewerName}</p>
                <p className="text-xs text-brand-muted">
                  {row.reviewerDepartment}
                </p>
              </td>
              <td className="px-4 py-3">
                <SentimentBadge sentiment={row.sentiment} />
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[0.6875rem] font-semibold text-sky-900 dark:border-sky-800 dark:bg-sky-950/35 dark:text-sky-200">
                    {Math.round(row.confidence * 100)}%
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full border border-violet-200 bg-violet-50 px-2 py-0.5 text-[0.6875rem] font-semibold text-violet-900 dark:border-violet-800 dark:bg-violet-950/35 dark:text-violet-200">
                    {row.category}
                  </span>
                </div>
              </td>
              <td className="clm-scroll-table-wrap max-w-md px-4 py-3 text-brand-ink/80">
                <p className="line-clamp-2">{row.comment}</p>
                <p className="mt-1 text-xs text-primary">
                  {t('vendorFeedback:list.viewDetail')}
                </p>
              </td>
            </tr>
          ))}
          {filtered.length === 0 ? (
            <tr>
              <td
                colSpan={4}
                className="px-4 py-8 text-center text-brand-muted"
              >
                {t('vendorFeedback:list.empty')}
              </td>
            </tr>
          ) : null}
        </tbody>
      </table>
    </div>
  );

  return (
    <>
      {embedded ? (
        table
      ) : (
        <Card className="overflow-hidden shadow-sm">
          <Card.Header className="flex flex-col gap-2 border-b border-brand-border px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <Card.Title className="text-sm font-semibold">
                {t('vendorFeedback:list.title')}
              </Card.Title>
              <Card.Description className="text-xs">
                {t('vendorFeedback:list.description')}
              </Card.Description>
            </div>
            {filterRow}
          </Card.Header>
          <Card.Content className="p-0">{table}</Card.Content>
        </Card>
      )}
      <FeedbackEntryDrawer entry={selected} onClose={() => setSelected(null)} />
    </>
  );
}
