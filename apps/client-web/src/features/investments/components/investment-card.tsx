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
import { formatDate, money } from '../lib/format.js';
import type { Investment, InvestmentStatus } from '../lib/types.js';
import { InvestmentStatusBadge } from './investment-status-badge.js';

function statusRail(status: InvestmentStatus): string {
  switch (status) {
    case 'ACTIVE':
      return 'border-l-emerald-500';
    case 'MATURED':
      return 'border-l-sky-500';
    case 'CANCELLED':
      return 'border-l-red-500';
    default:
      return 'border-l-gray-500';
  }
}

export function InvestmentCard({ row }: { row: Investment }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [expanded, setExpanded] = useState(false);

  const expandLabel = expanded
    ? t('contracts:viewLess', { defaultValue: 'View Less' })
    : t('contracts:viewMore', { defaultValue: 'View More' });
  const detailLabel = t('investments:list.openDetail');

  const typeLabel = t(`investments:types.${row.type}`);
  const amountLabel = money(row.amount, row.currency);

  const extraFields = [
    {
      key: 'referenceNumber',
      label: t('investments:fields.referenceNumber'),
      value: row.referenceNumber || '—',
    },
    {
      key: 'currency',
      label: t('investments:fields.currency'),
      value: row.currency,
    },
    {
      key: 'interestRate',
      label: t('investments:fields.interestRate'),
      value: row.interestRate == null ? '—' : `${row.interestRate}%`,
    },
    {
      key: 'expectedReturn',
      label: t('investments:fields.expectedReturn'),
      value:
        row.expectedReturn == null
          ? '—'
          : money(row.expectedReturn, row.currency),
    },
    {
      key: 'investmentDate',
      label: t('investments:fields.investmentDate'),
      value: formatDate(row.investmentDate),
    },
    {
      key: 'maturityDate',
      label: t('investments:fields.maturityDate'),
      value: formatDate(row.maturityDate),
    },
  ];

  const goDetail = () =>
    void navigate({
      to: '/investments/$investmentId',
      params: { investmentId: row.id },
    });

  return (
    <Card className={`${listEntityCardShell} ${statusRail(row.status)}`}>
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
                title={row.investmentNumber}
              >
                {row.investmentNumber}
              </p>
              <InvestmentStatusBadge status={row.status} />
            </div>
          </div>

          <div className="min-h-0 flex-1">
            <div className={listEntityPrimaryGrid4}>
              <ListEntityFieldCell
                label={t('investments:fields.name')}
                value={row.name}
              />
              <ListEntityFieldCell
                label={t('investments:fields.type')}
                value={typeLabel}
              />
              <ListEntityFieldCell
                label={t('investments:fields.provider')}
                value={row.provider}
              />
              <ListEntityFieldCell
                label={t('investments:fields.amount')}
                value={amountLabel}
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
              {t('investments:fields.investmentDate')}:{' '}
              {formatDate(row.investmentDate)}
            </span>
            <span
              className="hidden h-3 w-px shrink-0 bg-brand-border sm:block"
              aria-hidden
            />
            <span className="truncate">
              {t('investments:fields.maturityDate')}:{' '}
              {formatDate(row.maturityDate)}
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

export function InvestmentListRow({ row }: { row: Investment }) {
  const { t } = useTranslation();
  const navigate = useNavigate();

  const goDetail = () =>
    void navigate({
      to: '/investments/$investmentId',
      params: { investmentId: row.id },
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
            {row.name}
          </p>
          <InvestmentStatusBadge status={row.status} />
        </div>
        <p className="mt-0.5 truncate text-sm text-brand-ink/55">
          {[row.investmentNumber, t(`investments:types.${row.type}`), row.provider]
            .filter(Boolean)
            .join(' · ')}
        </p>
        <div className="mt-1.5 flex flex-wrap gap-1">
          <span className="clm-entity-list-meta">
            {money(row.amount, row.currency)}
          </span>
          <span className="clm-entity-list-meta">
            {formatDate(row.investmentDate)}
          </span>
          {row.maturityDate ? (
            <span className="clm-entity-list-meta">
              {formatDate(row.maturityDate)}
            </span>
          ) : null}
        </div>
      </div>
    </div>
  );
}
