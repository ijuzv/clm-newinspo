import { useTranslation } from '@clm/language';
import type { InvestmentStatus } from '../lib/types.js';

const statusClass: Record<InvestmentStatus, string> = {
  ACTIVE:
    'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200',
  MATURED:
    'border-sky-200 bg-sky-50 text-sky-900 dark:border-sky-800 dark:bg-sky-950/35 dark:text-sky-200',
  CANCELLED:
    'border-brand-border bg-brand-hover text-brand-ink/70',
};

export function InvestmentStatusBadge({
  status,
}: {
  status: InvestmentStatus;
}) {
  const { t } = useTranslation();
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${statusClass[status]}`}
    >
      <span
        className="h-1.5 w-1.5 rounded-full bg-current opacity-70"
        aria-hidden
      />
      {t(`investments:status.${status}`)}
    </span>
  );
}
