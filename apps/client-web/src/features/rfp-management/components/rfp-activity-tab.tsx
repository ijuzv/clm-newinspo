import { useTranslation } from '@clm/language';
import { formatDate } from '../../proposals/lib/format.js';
import type { SimActivity } from '../lib/rfp-lifecycle-sim.js';

export function RfpActivityTab({ items }: { items: SimActivity[] }) {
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
              <p className="text-sm font-semibold text-foreground">{item.title}</p>
              <time className="text-[11px] font-medium text-brand-muted">
                {formatDate(item.at)}
              </time>
            </div>
            <p className="mt-1 text-sm text-brand-ink/70">{item.actor}</p>
            {item.note ? (
              <p className="mt-1 text-xs text-brand-muted">{item.note}</p>
            ) : null}
          </article>
        </li>
      ))}
      {!ordered.length ? (
        <p className="ps-5 text-sm text-brand-muted">{t('rfp:sim.activity.empty')}</p>
      ) : null}
    </ol>
  );
}
