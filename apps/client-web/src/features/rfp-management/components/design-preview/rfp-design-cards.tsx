import { useTranslation } from '@clm/language';
import { formatAppDate } from '../../../../lib/datetime/format-app-date.js';
import { RfpStatusBadge } from '../rfp-badges.js';
import type { RfpListItem } from '../../lib/types.js';
import { daysUntil, rowTitle } from './rfp-design-shared.js';

export function RfpDesignCards({
  rows,
  layout,
  onOpen,
}: {
  rows: RfpListItem[];
  layout: 'grid' | 'stack';
  onOpen: (id: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <div
      className={`min-h-0 flex-1 overflow-y-auto scrollbar-none ${
        layout === 'grid'
          ? 'grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3'
          : 'flex flex-col gap-3'
      }`}
    >
      {rows.map((row) => {
        const days = daysUntil(row.submissionDeadline);
        const late = days != null && days < 0;
        return (
          <button
            key={row.id}
            type="button"
            onClick={() => onOpen(row.id)}
            className={`rounded-2xl border border-brand-border border-s-4 bg-clm-surface p-4 text-start hover:bg-brand-hover ${rail(row.status)}`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-xs text-brand-muted">
                  {row.rfpNumber}
                </p>
                <h3 className="mt-1 truncate text-base font-semibold text-brand-ink">
                  {rowTitle(row)}
                </h3>
              </div>
              <RfpStatusBadge status={row.status} />
            </div>
            <dl
              className={`mt-4 grid gap-3 text-sm ${
                layout === 'grid' ? 'grid-cols-2' : 'grid-cols-2 md:grid-cols-4'
              }`}
            >
              <Field
                label={t('rfp:fields.department', {
                  defaultValue: 'Department',
                })}
                value={row.department}
              />
              <Field
                label={t('rfp:fields.rfpCategory', {
                  defaultValue: 'RFP Category',
                })}
                value={row.category}
              />
              <Field
                label={t('rfp:fields.rfpType', { defaultValue: 'RFP Type' })}
                value={row.rfpType}
              />
              <Field
                label={t('rfp:fields.priority', { defaultValue: 'Priority' })}
                value={row.priority}
              />
              <Field
                label={t('rfp:fields.submissionDeadline', {
                  defaultValue: 'Submission Deadline',
                })}
                value={formatAppDate(row.submissionDeadline)}
                tone={late ? 'late' : undefined}
              />
              <Field
                label={t('rfp:designPreview.vendors')}
                value={String(row.invitedVendorCount)}
              />
              <Field
                label={t('rfp:fields.requestor', { defaultValue: 'Requestor' })}
                value={row.requesterName}
              />
              <Field
                label={t('rfp:designPreview.timing')}
                value={
                  days == null
                    ? '—'
                    : days < 0
                      ? t('rfp:designPreview.overdue', {
                          count: Math.abs(days),
                        })
                      : t('rfp:designPreview.daysLeft', { count: days })
                }
                tone={late ? 'late' : undefined}
              />
            </dl>
          </button>
        );
      })}
    </div>
  );
}

function Field({
  label,
  value,
  tone,
}: {
  label: string;
  value: string | null;
  tone?: 'late';
}) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] text-brand-muted">{label}</dt>
      <dd
        className={`truncate font-medium ${
          tone === 'late' ? 'text-red-600' : 'text-brand-ink'
        }`}
      >
        {value || '—'}
      </dd>
    </div>
  );
}

function rail(status: string): string {
  if (/open|published/i.test(status)) return 'border-s-sky-500';
  if (/award/i.test(status)) return 'border-s-emerald-500';
  if (/pending/i.test(status)) return 'border-s-yellow-400';
  if (/evaluat/i.test(status)) return 'border-s-violet-500';
  if (/refer/i.test(status)) return 'border-s-amber-500';
  if (/reject|cancel|no_proposals/i.test(status)) return 'border-s-red-500';
  return 'border-s-brand-border';
}
