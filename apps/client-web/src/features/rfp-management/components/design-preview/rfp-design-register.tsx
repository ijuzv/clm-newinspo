import { useTranslation } from '@clm/language';
import { formatAppDate } from '../../../../lib/datetime/format-app-date.js';
import { RfpStatusBadge } from '../rfp-badges.js';
import type { RfpListItem } from '../../lib/types.js';
import { daysUntil, rowTitle, Stat } from './rfp-design-shared.js';

export function RfpDesignRegister({
  rows,
  onOpen,
}: {
  rows: RfpListItem[];
  onOpen: (id: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto scrollbar-none">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label={t('rfp:stats.total')} value={rows.length} />
        <Stat
          label={t('rfp:stats.inFlight')}
          value={rows.filter((row) => !/award|draft|cancel|closed/.test(row.status)).length}
        />
        <Stat
          label={t('rfp:designPreview.dueSoon')}
          value={
            rows.filter((row) => {
              const days = daysUntil(row.submissionDeadline);
              return days != null && days >= 0 && days <= 10;
            }).length
          }
        />
        <Stat
          label={t('rfp:stats.awarded')}
          value={rows.filter((row) => /award/.test(row.status)).length}
        />
      </div>
      <div className="overflow-x-auto rounded-2xl border border-brand-border bg-clm-surface">
        <table className="min-w-[860px] w-full text-sm">
          <thead className="border-b border-brand-border text-start text-xs uppercase tracking-wide text-brand-muted">
            <tr>
              <th className="px-4 py-3 font-medium">{t('rfp:fields.rfpNumber', { defaultValue: 'RFP' })}</th>
              <th className="px-4 py-3 font-medium">{t('rfp:fields.rfpName', { defaultValue: 'Name' })}</th>
              <th className="px-4 py-3 font-medium">{t('rfp:fields.department', { defaultValue: 'Department' })}</th>
              <th className="px-4 py-3 font-medium">{t('rfp:fields.deadline', { defaultValue: 'Deadline' })}</th>
              <th className="px-4 py-3 font-medium">{t('rfp:designPreview.vendors')}</th>
              <th className="px-4 py-3 font-medium">{t('rfp:fields.status', { defaultValue: 'Status' })}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const days = daysUntil(row.submissionDeadline);
              const late = days != null && days < 0;
              return (
                <tr
                  key={row.id}
                  className="cursor-pointer border-b border-brand-border last:border-0 hover:bg-brand-hover"
                  onClick={() => onOpen(row.id)}
                >
                  <td className="px-4 py-3 font-medium tabular-nums text-brand-ink">
                    {row.rfpNumber}
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-medium text-brand-ink">{rowTitle(row)}</p>
                    <p className="text-xs text-brand-muted">
                      {row.category} · {row.priority}
                    </p>
                  </td>
                  <td className="px-4 py-3 text-brand-muted">{row.department}</td>
                  <td className={`px-4 py-3 tabular-nums ${late ? 'text-red-600' : 'text-brand-ink'}`}>
                    {formatAppDate(row.submissionDeadline)}
                  </td>
                  <td className="px-4 py-3 tabular-nums">{row.invitedVendorCount}</td>
                  <td className="px-4 py-3">
                    <RfpStatusBadge status={row.status} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
