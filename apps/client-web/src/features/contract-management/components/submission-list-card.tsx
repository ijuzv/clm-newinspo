import React, { useState } from 'react';
import { useTranslation } from '@clm/language';
import {
  ArrowUturnLeftIcon,
  CheckCircleIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  ClockIcon,
  ExclamationCircleIcon,
  PencilSquareIcon,
} from '@heroicons/react/24/outline';
import {
  ListEntityFieldCell,
  listEntityCardShell,
  listEntityExtraGrid5,
  listEntityPrimaryGrid6,
} from '../../../components/list-entity-card.js';
import type { ListFormSubmissionItem } from '../../form-builder/api/form-submissions-api.js';
import { contractSubmissionCode } from '../lib/contract-list-display.js';
import { Badge } from '../../form-builder/ui/badge.js';
import { Card } from '../../form-builder/ui/card.js';
import { workflowStatusTone } from '../lib/contract-status.js';
import { roleBadgeSolid } from '../lib/role-badge-tone.js';
import { formatDate } from '../../proposals/lib/format.js';

type ListRow = { key: string; label: string; value: string };

function StatusIcon({ status }: { status: string }): React.ReactElement {
  const className = 'h-3.5 w-3.5 shrink-0';
  switch (status) {
    case 'pending':
      return <ClockIcon className={className} aria-hidden />;
    case 'submitted':
    case 'approved':
      return <CheckCircleIcon className={className} aria-hidden />;
    case 'rejected':
      return <ExclamationCircleIcon className={className} aria-hidden />;
    case 'referback':
      return <ArrowUturnLeftIcon className={className} aria-hidden />;
    case 'draft':
    default:
      return <PencilSquareIcon className={className} aria-hidden />;
  }
}

function IconButton({
  label,
  onClick,
  className,
  expanded,
  children,
}: {
  label: string;
  onClick: () => void;
  className?: string;
  expanded?: boolean;
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      aria-expanded={expanded}
      className={`inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border transition ${className ?? ''}`}
    >
      {children}
    </button>
  );
}

export function SubmissionListCard({
  item,
  onEdit,
  onViewDetail,
}: {
  item: ListFormSubmissionItem;
  onEdit?: () => void;
  onViewDetail?: () => void;
}): React.ReactElement {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);

  const status = item.submissionStatus;
  const tone = workflowStatusTone(status);
  const roleName = item.roleName?.trim() || null;

  const showInListRows: ListRow[] = item.formFields.map((field, index) => ({
    key: `${field.fieldName ?? 'field'}-${index}`,
    label: field.fieldName?.trim() || t('contracts:field'),
    value: field.fieldValue?.trim() || '—',
  }));

  const monetaryValue =
    item.budgetValue != null
      ? `${item.budgetCurrency ?? ''} ${item.budgetValue}`.trim()
      : '—';
  const startDate = item.contractStartDate ?? '—';
  const endDate = item.contractEndDate ?? '—';
  const contractName = item.contractName?.trim() || '—';
  const vendor = item.vendorName?.trim() || '—';
  const department = item.departmentName?.trim() || '—';
  const createdAt = formatDate(item.formSubmittedAt);
  const createdBy = item.formSubmittedBy?.trim() || '—';
  const hasExtra = showInListRows.length > 0;
  const editLabel = t('contracts:editDraft', { defaultValue: 'Edit draft' });
  const detailLabel = t('contracts:viewDetail', {
    defaultValue: 'View detail',
  });
  const expandLabel = expanded
    ? t('contracts:viewLess', { defaultValue: 'View Less' })
    : t('contracts:viewMore', { defaultValue: 'View More' });

  const openDetail = () => {
    onViewDetail?.();
  };

  return (
    <Card className={`${listEntityCardShell} ${tone.rail}`}>
      <div className="flex h-full min-h-0 flex-col">
        {/* Upper: everything above the footer border — full-area detail click. */}
        <div
          className={`flex min-h-0 flex-1 flex-col gap-2 p-3 pb-2 sm:px-4 sm:pt-3 ${onViewDetail
            ? 'cursor-pointer outline-none [&_*]:cursor-pointer focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40'
            : ''
            }`}
          role={onViewDetail ? 'link' : undefined}
          tabIndex={onViewDetail ? 0 : undefined}
          aria-label={onViewDetail ? detailLabel : undefined}
          onClick={onViewDetail ? openDetail : undefined}
          onKeyDown={
            onViewDetail
              ? (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  openDetail();
                }
              }
              : undefined
          }
        >
          <div className="flex shrink-0 flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <p
                className="min-w-0 truncate font-mono text-xs text-brand-muted"
                title={contractSubmissionCode(item)}
              >
                {contractSubmissionCode(item)}
              </p>
              <Badge
                variant="tone"
                className={`inline-flex shrink-0 items-center gap-1 capitalize ${tone.badge}`}
              >
                <StatusIcon status={status} />
                {t(`contracts:${status}`, { defaultValue: status })}
              </Badge>
            </div>
            {roleName ? (
              <Badge
                variant="tone"
                className={`inline-flex w-fit max-w-full shrink-0 truncate capitalize sm:max-w-[40%] ${roleBadgeSolid(roleName)}`}
                title={roleName}
              >
                {roleName}
              </Badge>
            ) : null}
          </div>

          <div className="min-h-0 flex-1">
            <div className={listEntityPrimaryGrid6}>
              <ListEntityFieldCell
                label={t('contracts:contractName', {
                  defaultValue: 'Contract name',
                })}
                value={contractName}
              />
              <ListEntityFieldCell
                label={t('contracts:vendor')}
                value={vendor}
              />
              <ListEntityFieldCell
                label={t('contracts:department')}
                value={department}
              />
              <ListEntityFieldCell
                label={t('contracts:contractStartDate')}
                value={formatDate(startDate)}
              />
              <ListEntityFieldCell
                label={t('contracts:contractEndDate')}
                value={formatDate(endDate)}
              />
              <ListEntityFieldCell
                label={t('contracts:contractValue')}
                value={monetaryValue || '—'}
              />
            </div>

            {expanded && hasExtra ? (
              <div className="mt-2 max-h-40 min-h-0 shrink-0 overflow-y-auto border-t border-brand-border pt-2">
                <div className={listEntityExtraGrid5}>
                  {showInListRows.map((row) => (
                    <ListEntityFieldCell
                      key={row.key}
                      label={row.label}
                      value={row.value}
                    />
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        </div>

        {/* Lower: created meta + actions — not part of detail navigation. */}
        <div className="mt-auto flex shrink-0 gap-2 border-t border-brand-border px-3 py-2 sm:h-10 sm:flex-row sm:items-center sm:justify-between sm:gap-2 sm:px-4 sm:py-0">
          <p className="flex min-w-0 flex-col gap-0.5 text-xs text-brand-muted sm:flex-row sm:items-center sm:gap-3">
            <span className="truncate">
              {t('contracts:createdAt')}: {createdAt}
            </span>
            <span
              className="hidden h-3 w-px shrink-0 bg-brand-border sm:block"
              aria-hidden
            />
            <span className="truncate">
              {t('contracts:createdBy')}: {createdBy}
            </span>
          </p>
          <div className="flex h-8 shrink-0 items-center justify-end gap-1.5">
            {onEdit ? (
              <IconButton
                label={editLabel}
                onClick={onEdit}
                className="border-brand-border bg-clm-surface text-brand-ink/80 hover:border-brand/40 hover:bg-brand-hover hover:text-brand"
              >
                <PencilSquareIcon className="h-4 w-4" aria-hidden />
              </IconButton>
            ) : null}
            {hasExtra ? (
              <IconButton
                label={expandLabel}
                onClick={() => setExpanded((v) => !v)}
                expanded={expanded}
                className="border-brand-border bg-brand-hover text-brand-ink/80 hover:bg-brand-hover"
              >
                {expanded ? (
                  <ChevronUpIcon className="h-4 w-4" aria-hidden />
                ) : (
                  <ChevronDownIcon className="h-4 w-4" aria-hidden />
                )}
              </IconButton>
            ) : null}
          </div>
        </div>
      </div>
    </Card>
  );
}
