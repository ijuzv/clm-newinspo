import { useTranslation } from '@clm/language';
import type {
  FinanceInvoiceStatus,
  FinancePurchaseOrder,
} from '../lib/types.js';

const poStatusClass: Record<FinancePurchaseOrder['status'], string> = {
  open: 'border-sky-200 bg-sky-50 text-sky-900 dark:border-sky-800 dark:bg-sky-950/35 dark:text-sky-200',
  partially_invoiced:
    'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200',
  closed:
    'border-violet-200 bg-violet-50 text-violet-900 dark:border-violet-800 dark:bg-violet-950/45 dark:text-violet-200',
};

const invoiceStatusClass: Record<FinanceInvoiceStatus, string> = {
  draft: 'border-brand-border bg-brand-hover text-brand-ink/70',
  submitted:
    'border-sky-200 bg-sky-50 text-sky-900 dark:border-sky-800 dark:bg-sky-950/35 dark:text-sky-200',
  paid: 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200',
  overdue:
    'border-red-200 bg-red-50 text-red-800 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200',
};

function StatusDotBadge({
  className,
  label,
}: {
  className: string;
  label: string;
}) {
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${className}`}
    >
      <span
        className="h-1.5 w-1.5 rounded-full bg-current opacity-70"
        aria-hidden
      />
      {label}
    </span>
  );
}

export function PoStatusBadge({
  status,
}: {
  status: FinancePurchaseOrder['status'];
}) {
  const { t } = useTranslation();
  return (
    <StatusDotBadge
      className={poStatusClass[status]}
      label={t(`contractFinance:po.status.${status}`)}
    />
  );
}

export function InvoiceStatusBadge({
  status,
}: {
  status: FinanceInvoiceStatus;
}) {
  const { t } = useTranslation();
  return (
    <StatusDotBadge
      className={invoiceStatusClass[status]}
      label={t(`contractFinance:invoiceStatus.${status}`)}
    />
  );
}

export function FinanceUtilizationBadge({ percent }: { percent: number }) {
  const { t } = useTranslation();
  const high = percent >= 90;
  return (
    <StatusDotBadge
      className={
        high
          ? 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200'
          : 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200'
      }
      label={t('contractFinance:list.utilizationBadge', { pct: percent })}
    />
  );
}
