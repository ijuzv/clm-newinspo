import { useState } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { useTranslation } from '@clm/language';
import {
  ChevronDownIcon,
  ChevronUpIcon,
  EyeIcon,
} from '@heroicons/react/24/outline';
import {
  ListEntityFieldCell,
  listEntityCardShell,
  listEntityExtraGrid4,
  listEntityPrimaryGrid4,
} from '../../../components/list-entity-card.js';
import { Card } from '../../form-builder/ui/card.js';
import { formatDate, money } from '../lib/format.js';
import type { Reimbursement, ReimbursementStatus } from '../lib/types.js';
import { ReimbursementStatusBadge } from './reimbursement-status-badge.js';

function statusRail(status: ReimbursementStatus): string {
  switch (status) {
    case 'APPROVED':
      return 'border-l-emerald-500';
    case 'UNDER_REVIEW':
    case 'SUBMITTED':
      return 'border-l-amber-500';
    case 'REJECTED':
    case 'CANCELLED':
      return 'border-l-red-500';
    case 'REFER_BACK':
      return 'border-l-violet-500';
    case 'DRAFT':
    default:
      return 'border-l-gray-500';
  }
}

export function ReimbursementCard({ row }: { row: Reimbursement }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [expanded, setExpanded] = useState(false);

  const expandLabel = expanded
    ? t('contracts:viewLess', { defaultValue: 'View Less' })
    : t('contracts:viewMore', { defaultValue: 'View More' });
  const detailLabel = t('reimbursement:list.view');

  const primaryFields = [
    {
      key: 'type',
      label: t('reimbursement:fields.type'),
      value: t(`reimbursement:types.${row.type}`),
    },
    {
      key: 'requestor',
      label: t('reimbursement:fields.requestor'),
      value: row.requestorName || '—',
    },
    {
      key: 'department',
      label: t('reimbursement:fields.department'),
      value: row.department || '—',
    },
    {
      key: 'amount',
      label: t('reimbursement:fields.amount'),
      value: money(row.amount, row.currency),
    },
  ];

  const extraFields = [
    {
      key: 'expenseDate',
      label: t('reimbursement:fields.expenseDate'),
      value: formatDate(row.expenseDate),
    },
    {
      key: 'submittedAt',
      label: t('reimbursement:fields.submittedAt'),
      value: formatDate(row.submittedAt ?? row.createdAt),
    },
    {
      key: 'paymentMethod',
      label: t('reimbursement:fields.paymentMethod'),
      value: t(`reimbursement:paymentMethods.${row.paymentMethod}`),
    },
    {
      key: 'currency',
      label: t('reimbursement:fields.currency'),
      value: row.currency,
    },
    {
      key: 'businessPurpose',
      label: t('reimbursement:fields.businessPurpose'),
      value: row.businessPurpose || '—',
    },
  ];

  const goDetail = () =>
    void navigate({
      to: '/reimbursement/$reimbursementId',
      params: { reimbursementId: row.id },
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
                title={row.requestNumber}
              >
                {row.requestNumber}
              </p>
              <ReimbursementStatusBadge status={row.status} />
            </div>
          </div>

          <div className="min-h-0 flex-1">
            <div className={listEntityPrimaryGrid4}>
              {primaryFields.map((field) => (
                <ListEntityFieldCell
                  key={field.key}
                  label={field.label}
                  value={field.value}
                />
              ))}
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
              {t('contracts:createdAt', { defaultValue: 'Created At' })}:{' '}
              {formatDate(row.createdAt)}
            </span>
            <span
              className="hidden h-3 w-px shrink-0 bg-brand-border sm:block"
              aria-hidden
            />
            <span className="truncate">
              {t('contracts:createdBy', { defaultValue: 'Created By' })}:{' '}
              {row.requestorName || '—'}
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

export function ReimbursementListRow({ row }: { row: Reimbursement }) {
  const { t } = useTranslation();

  return (
    <Link
      to="/reimbursement/$reimbursementId"
      params={{ reimbursementId: row.id }}
      className="clm-entity-list-row outline-none focus-visible:ring-2 focus-visible:ring-brand"
    >
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="truncate font-[family-name:var(--font-display)] text-base font-semibold text-brand-ink">
            {t(`reimbursement:types.${row.type}`)}
          </p>
          <ReimbursementStatusBadge status={row.status} />
        </div>
        <p className="mt-0.5 truncate text-sm text-brand-ink/55">
          <span className="font-mono text-brand">{row.requestNumber}</span>
          <span className="text-brand-ink/35"> · </span>
          {row.requestorName}
          <span className="text-brand-ink/35"> · </span>
          {row.department}
        </p>
        <p className="mt-1 text-xs text-brand-ink/50">
          {money(row.amount, row.currency)}
          <span className="text-brand-ink/35"> · </span>
          {formatDate(row.submittedAt ?? row.createdAt)}
        </p>
      </div>
      <span className="inline-flex items-center gap-1 text-sm font-medium text-brand">
        <EyeIcon className="h-4 w-4" aria-hidden />
        {t('reimbursement:list.view')}
      </span>
    </Link>
  );
}
