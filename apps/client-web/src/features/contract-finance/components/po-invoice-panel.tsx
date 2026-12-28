import { useState } from 'react';
import { useTranslation } from '@clm/language';
import { Card } from '@heroui/react';
import { ChevronDownIcon, ChevronRightIcon } from '@heroicons/react/24/outline';
import { cn } from '../../form-builder/lib/utils.js';
import type { FinanceInvoice, FinancePurchaseOrder } from '../lib/types.js';
import { InvoiceStatusBadge, PoStatusBadge } from './finance-status-badges.js';

function money(amount: number, currency: string) {
  return new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(amount);
}

function poInvoiced(po: FinancePurchaseOrder) {
  return po.invoices.reduce((s, i) => s + i.amount, 0);
}

export function PoInvoiceCard({ po }: { po: FinancePurchaseOrder }) {
  const { t } = useTranslation();
  const invoiced = poInvoiced(po);

  return (
    <Card className="overflow-hidden border border-brand-border bg-clm-surface shadow-[var(--clm-shadow-sm)]">
      <Card.Header className="flex-row items-start gap-3 border-b border-brand-border px-5 py-4">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-wide text-brand-ink/55">
            {t('contractFinance:po.label')}
          </p>
          <Card.Title className="mt-0.5 font-mono text-base text-brand-ink">
            {po.reference}
          </Card.Title>
          <Card.Description className="text-brand-ink/60">
            {po.description}
          </Card.Description>
        </div>
        <div className="flex flex-col items-end gap-1.5 text-end">
          <p className="text-sm font-semibold tabular-nums text-brand-ink">
            {money(po.amount, po.currency)}
          </p>
          <PoStatusBadge status={po.status} />
        </div>
      </Card.Header>
      <Card.Content className="space-y-2 px-5 py-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-brand-ink/45">
          {t('contractFinance:invoices.label')} ({po.invoices.length})
        </p>
        {po.invoices.length === 0 ? (
          <p className="text-sm text-brand-ink/50">
            {t('contractFinance:invoices.empty')}
          </p>
        ) : (
          <ul className="divide-y divide-brand-border overflow-hidden rounded-lg border border-brand-border">
            {po.invoices.map((inv) => (
              <InvoiceRow key={inv.id} invoice={inv} />
            ))}
          </ul>
        )}
        <p className="pt-1 text-xs text-brand-ink/50">
          {t('contractFinance:po.invoicedVsPo', {
            invoiced: money(invoiced, po.currency),
            total: money(po.amount, po.currency),
          })}
        </p>
      </Card.Content>
    </Card>
  );
}

export function PoInvoiceListRow({ po }: { po: FinancePurchaseOrder }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(po.invoices.length > 0);
  const invoiced = poInvoiced(po);
  const hasInvoices = po.invoices.length > 0;

  return (
    <div className="overflow-hidden rounded-xl border border-brand-border bg-clm-surface">
      <button
        type="button"
        className="clm-entity-list-row w-full border-0 text-start outline-none focus-visible:ring-2 focus-visible:ring-brand"
        onClick={() => hasInvoices && setOpen((v) => !v)}
        aria-expanded={hasInvoices ? open : undefined}
        disabled={!hasInvoices}
      >
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-mono text-sm font-semibold text-brand-ink">
              {po.reference}
            </p>
            <PoStatusBadge status={po.status} />
          </div>
          <p className="mt-0.5 truncate text-sm text-brand-ink/55">
            {po.description}
          </p>
          <p className="mt-1 text-xs text-brand-ink/50">
            {money(po.amount, po.currency)}
            <span className="text-brand-ink/35"> · </span>
            {t('contractFinance:po.invoicedVsPo', {
              invoiced: money(invoiced, po.currency),
              total: money(po.amount, po.currency),
            })}
          </p>
        </div>
        {hasInvoices ? (
          open ? (
            <ChevronDownIcon className="h-4 w-4 shrink-0 text-brand-ink/40" />
          ) : (
            <ChevronRightIcon className="h-4 w-4 shrink-0 text-brand-ink/40" />
          )
        ) : (
          <span className="text-xs text-brand-ink/45">
            {t('contractFinance:invoices.empty')}
          </span>
        )}
      </button>
      {open && hasInvoices ? (
        <ul className="border-t border-brand-border bg-brand-hover/40">
          {po.invoices.map((inv) => (
            <InvoiceRow key={inv.id} invoice={inv} nested />
          ))}
        </ul>
      ) : null}
    </div>
  );
}

export function PoInvoiceTable({ pos }: { pos: FinancePurchaseOrder[] }) {
  const { t } = useTranslation();

  return (
    <div className="clm-scroll-table max-h-full rounded-xl border border-brand-border bg-clm-surface">
      <table className="text-start text-sm">
        <thead className="border-b border-brand-border bg-brand-hover text-xs uppercase text-brand-ink/55">
          <tr>
            <th className="px-3 py-2.5">{t('contractFinance:po.label')}</th>
            <th className="px-3 py-2.5">
              {t('rfp:fields.status', { defaultValue: 'Status' })}
            </th>
            <th className="px-3 py-2.5">{t('contractFinance:fields.committed')}</th>
            <th className="px-3 py-2.5">{t('contractFinance:fields.invoiced')}</th>
            <th className="px-3 py-2.5">{t('contractFinance:invoices.label')}</th>
          </tr>
        </thead>
        <tbody>
          {pos.map((po) => {
            const invoiced = poInvoiced(po);
            return (
              <tr
                key={po.id}
                className="border-b border-brand-border/60 last:border-0"
              >
                <td className="px-3 py-2.5">
                  <p className="font-mono text-xs font-semibold text-brand">
                    {po.reference}
                  </p>
                  <p className="truncate text-xs text-brand-ink/55">
                    {po.description}
                  </p>
                </td>
                <td className="px-3 py-2.5">
                  <PoStatusBadge status={po.status} />
                </td>
                <td className="px-3 py-2.5 tabular-nums">
                  {money(po.amount, po.currency)}
                </td>
                <td className="px-3 py-2.5 tabular-nums">
                  {money(invoiced, po.currency)}
                </td>
                <td className="px-3 py-2.5">
                  {po.invoices.length === 0 ? (
                    <span className="text-brand-ink/45">—</span>
                  ) : (
                    <div className="flex flex-col gap-1.5">
                      {po.invoices.map((inv) => (
                        <div
                          key={inv.id}
                          className="flex flex-wrap items-center gap-2"
                        >
                          <span className="font-mono text-xs">
                            {inv.reference}
                          </span>
                          <span className="tabular-nums text-xs">
                            {money(inv.amount, inv.currency)}
                          </span>
                          <InvoiceStatusBadge status={inv.status} />
                        </div>
                      ))}
                    </div>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function InvoiceRow({
  invoice,
  nested,
}: {
  invoice: FinanceInvoice;
  nested?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <li
      className={cn(
        'flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-sm',
        nested && 'border-b border-brand-border/50 last:border-0 px-4',
      )}
    >
      <div>
        <p className="font-mono font-medium text-brand-ink">
          {invoice.reference}
        </p>
        <p className="text-xs text-brand-ink/50">
          {t('contractFinance:invoices.issued')}: {invoice.issuedAt}
          {invoice.paidAt
            ? ` · ${t('contractFinance:invoices.paid')}: ${invoice.paidAt}`
            : ''}
        </p>
      </div>
      <div className="flex items-center gap-2">
        <span className="font-medium tabular-nums text-brand-ink">
          {money(invoice.amount, invoice.currency)}
        </span>
        <InvoiceStatusBadge status={invoice.status} />
      </div>
    </li>
  );
}
