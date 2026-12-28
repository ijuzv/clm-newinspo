import { useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useTranslation } from '@clm/language';
import { ChevronDownIcon, ChevronUpIcon } from '@heroicons/react/24/outline';
import {
  ListEntityFieldCell,
  listEntityCardShell,
  listEntityExtraGrid4,
  listEntityPrimaryGrid4,
} from '../../../components/list-entity-card.js';
import { Card } from '../../form-builder/ui/card.js';
import type { FinanceContractListItem } from '../lib/types.js';
import { FinanceUtilizationBadge } from './finance-status-badges.js';

function money(amount: number, currency: string) {
  return new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(amount);
}

function utilizationPercent(row: FinanceContractListItem) {
  return row.budgetAmount > 0
    ? Math.min(100, Math.round((row.paidAmount / row.budgetAmount) * 100))
    : 0;
}

function utilizationRail(percent: number): string {
  if (percent >= 100) return 'border-l-orange-500';
  if (percent >= 90) return 'border-l-amber-500';
  if (percent >= 50) return 'border-l-sky-500';
  return 'border-l-emerald-500';
}

export function FinanceContractCard({ row }: { row: FinanceContractListItem }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [expanded, setExpanded] = useState(false);

  const utilized = utilizationPercent(row);
  const remaining = row.budgetAmount - row.paidAmount;
  const expandLabel = expanded
    ? t('contracts:viewLess', { defaultValue: 'View Less' })
    : t('contracts:viewMore', { defaultValue: 'View More' });
  const detailLabel = t('contractFinance:list.openDetail');

  const extraFields = [
    {
      key: 'committed',
      label: t('contractFinance:fields.committed'),
      value: money(row.committedAmount, row.budgetCurrency),
    },
    {
      key: 'invoiced',
      label: t('contractFinance:fields.invoiced'),
      value: money(row.invoicedAmount, row.budgetCurrency),
    },
    {
      key: 'remaining',
      label: t('contractFinance:fields.remaining'),
      value: money(remaining, row.budgetCurrency),
    },
  ];

  const goDetail = () =>
    void navigate({
      to: '/contract-finance/$contractId',
      params: { contractId: row.id },
    });

  return (
    <Card className={`${listEntityCardShell} ${utilizationRail(utilized)}`}>
      <div className="flex h-full min-h-0 flex-col">
        <div
          className="flex min-h-0 flex-1 cursor-pointer flex-col gap-2 p-3 pb-2 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40 sm:px-4 sm:pt-3 [&_*]:cursor-pointer"
          role="link"
          tabIndex={0}
          aria-label={detailLabel}
          onClick={goDetail}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              goDetail();
            }
          }}
        >
          <div className="flex shrink-0 flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <p
                className="min-w-0 truncate font-mono text-xs text-brand-muted"
                title={row.reference}
              >
                {row.reference}
              </p>
              <FinanceUtilizationBadge percent={utilized} />
            </div>
          </div>

          <div className="min-h-0 flex-1">
            <div className={listEntityPrimaryGrid4}>
              <ListEntityFieldCell
                label={t('contractFinance:list.contract')}
                value={row.title}
              />
              <ListEntityFieldCell
                label={t('contractFinance:list.vendor')}
                value={row.vendorName}
              />
              <ListEntityFieldCell
                label={t('contractFinance:fields.budget')}
                value={money(row.budgetAmount, row.budgetCurrency)}
              />
              <ListEntityFieldCell
                label={t('contractFinance:fields.paid')}
                value={money(row.paidAmount, row.budgetCurrency)}
              />
            </div>

            {expanded ? (
              <div className="mt-2 max-h-40 min-h-0 shrink-0 overflow-y-auto border-t border-brand-border pt-2">
                <div className={listEntityExtraGrid4}>
                  {extraFields.map((field) => (
                    <ListEntityFieldCell
                      key={field.key}
                      label={field.label}
                      value={field.value}
                    />
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        </div>

        <div className="mt-auto flex shrink-0 gap-2 border-t border-brand-border px-3 py-2 sm:h-10 sm:flex-row sm:items-center sm:justify-between sm:gap-2 sm:px-4 sm:py-0">
          <p className="flex min-w-0 flex-col gap-0.5 text-xs text-brand-muted sm:flex-row sm:items-center sm:gap-3">
            <span className="truncate">
              {t('contractFinance:fields.committed')}:{' '}
              {money(row.committedAmount, row.budgetCurrency)}
            </span>
            <span
              className="hidden h-3 w-px shrink-0 bg-brand-border sm:block"
              aria-hidden
            />
            <span className="truncate">
              {t('contractFinance:fields.remaining')}:{' '}
              {money(remaining, row.budgetCurrency)}
            </span>
          </p>
          <div className="flex h-8 shrink-0 items-center justify-end gap-1.5">
            <button
              type="button"
              aria-label={expandLabel}
              title={expandLabel}
              aria-expanded={expanded}
              className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-brand-border bg-brand-hover text-brand-ink/80 transition hover:bg-brand-hover"
              onClick={(e) => {
                e.stopPropagation();
                setExpanded((v) => !v);
              }}
            >
              {expanded ? (
                <ChevronUpIcon className="h-4 w-4" aria-hidden />
              ) : (
                <ChevronDownIcon className="h-4 w-4" aria-hidden />
              )}
            </button>
          </div>
        </div>
      </div>
    </Card>
  );
}

export function FinanceContractListRow({
  row,
}: {
  row: FinanceContractListItem;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const utilized = utilizationPercent(row);

  const goDetail = () =>
    void navigate({
      to: '/contract-finance/$contractId',
      params: { contractId: row.id },
    });

  return (
    <div
      className="clm-entity-list-row cursor-pointer"
      role="button"
      tabIndex={0}
      onClick={goDetail}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          goDetail();
        }
      }}
    >
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="truncate font-display text-base font-semibold text-brand-ink">
            {row.title}
          </p>
          <FinanceUtilizationBadge percent={utilized} />
        </div>
        <p className="mt-0.5 truncate text-sm text-brand-ink/55">
          {[row.reference, row.vendorName].filter(Boolean).join(' · ')}
        </p>
        <div className="mt-1.5 flex flex-wrap gap-1">
          <span className="clm-entity-list-meta">
            {money(row.budgetAmount, row.budgetCurrency)}
          </span>
          <span className="clm-entity-list-meta">
            {t('contractFinance:fields.paid')}:{' '}
            {money(row.paidAmount, row.budgetCurrency)}
          </span>
        </div>
      </div>
    </div>
  );
}

export { money, utilizationPercent };
