import { useTranslation } from '@clm/language';
import { formatDate } from '../../proposals/lib/format.js';
import type { RfpDetailActivity } from '../api/rfp-form-api.js';

function statusBadgeClass(status: string): string {
  const key = status.toLowerCase();
  if (key === 'completed' || key === 'approved') {
    return 'border-emerald-200 bg-emerald-50 text-emerald-800';
  }
  if (key === 'rejected') {
    return 'border-red-200 bg-red-50 text-red-700';
  }
  if (key === 'current' || key === 'in_progress') {
    return 'border-sky-200 bg-sky-50 text-sky-800';
  }
  return 'border-brand-border bg-brand-hover text-brand-ink/70';
}

export function RfpApiActivityTab({ items }: { items: RfpDetailActivity[] }) {
  const { t } = useTranslation();
  const ordered = [...items].sort((a, b) => a.at.localeCompare(b.at));

  return (
    <ol className="relative ms-2 space-y-0 border-s-2 border-sky-200">
      {ordered.map((item, index) => (
        <li key={item.id} className="relative ps-5">
          <span className="absolute -start-[7px] top-3 h-3.5 w-3.5 rounded-full border-2 border-white bg-sky-500 shadow-sm" />
          <article
            className={`mb-4 rounded-xl border border-brand-border bg-clm-surface px-4 py-3 shadow-sm ${
              index === ordered.length - 1 ? 'mb-0' : ''
            }`}
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <p className="text-sm font-semibold text-foreground">
                  {item.label}
                </p>
                {item.status ? (
                  <span
                    className={`inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase ${statusBadgeClass(item.status)}`}
                  >
                    {t(`rfp:sim.workflow.badge.${item.status}`, {
                      defaultValue: item.status,
                    })}
                  </span>
                ) : null}
              </div>
              {item.type !== 'rfp_origin' ? (
                <time className="text-[11px] font-medium text-brand-muted">
                  {formatDate(item.at)}
                </time>
              ) : null}
            </div>
            {item.actorName ? (
              <p className="mt-1 text-sm text-brand-ink/70">{item.actorName}</p>
            ) : null}
            {item.comments ? (
              <p className="mt-1 text-xs text-brand-muted">{item.comments}</p>
            ) : null}
          </article>
        </li>
      ))}
      {!ordered.length ? (
        <p className="ps-5 text-sm text-brand-muted">
          {t('rfp:sim.activity.empty')}
        </p>
      ) : null}
    </ol>
  );
}
