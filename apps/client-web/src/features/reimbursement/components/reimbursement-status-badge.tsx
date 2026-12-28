import { useTranslation } from '@clm/language';
import type { ReimbursementStatus } from '../lib/types.js';

const statusClass: Record<ReimbursementStatus, string> = {
  DRAFT: 'border-brand-border bg-brand-hover text-brand-ink/70',
  SUBMITTED:
    'border-sky-200 bg-sky-50 text-sky-900 dark:border-sky-800 dark:bg-sky-950/35 dark:text-sky-200',
  UNDER_REVIEW:
    'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200',
  APPROVED:
    'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200',
  REJECTED:
    'border-red-200 bg-red-50 text-red-800 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200',
  REFER_BACK:
    'border-violet-200 bg-violet-50 text-violet-900 dark:border-violet-800 dark:bg-violet-950/45 dark:text-violet-200',
  CANCELLED: 'border-brand-border bg-brand-hover text-brand-ink/70',
};

export function ReimbursementStatusBadge({
  status,
}: {
  status: ReimbursementStatus;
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
      {t(`reimbursement:status.${status}`)}
    </span>
  );
}
