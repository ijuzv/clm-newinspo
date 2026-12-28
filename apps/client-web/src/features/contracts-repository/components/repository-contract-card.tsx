import React, { useState } from 'react';
import { useTranslation } from '@clm/language';
import {
  ChevronDownIcon,
  ChevronUpIcon,
  LinkIcon,
} from '@heroicons/react/24/outline';
import {
  ListEntityFieldCell,
  listEntityCardShell,
  listEntityExtraGrid5,
  listEntityPrimaryGrid5,
} from '../../../components/list-entity-card.js';
import { Card } from '../../form-builder/ui/card.js';
import { repositoryLifecycleTone } from '../lib/repository-lifecycle-tone.js';
import type { RepositoryContractListItem } from '../lib/repository-types.js';
import { formatAppDate } from '../../../lib/datetime/format-app-date.js';
import { RepositoryStatusBadge } from './repository-status-badge.js';

function formatMoney(amount: number | null, currency: string | null) {
  if (amount == null) return '—';
  return `${currency ?? ''} ${amount}`.trim();
}

function formatDate(iso: string | null) {
  return formatAppDate(iso);
}

function formatCreatedAt(iso: string | null | undefined) {
  return formatAppDate(iso);
}

export function RepositoryContractCard({
  contract,
  onViewDetail,
}: {
  contract: RepositoryContractListItem;
  onViewDetail: () => void;
}): React.ReactElement {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);

  const displayStatus = contract.lifecycleStatus;
  const tone = repositoryLifecycleTone(displayStatus);
  const detailLabel = t('contracts:viewDetail', {
    defaultValue: 'View detail',
  });
  const expandLabel = expanded
    ? t('contracts:viewLess', { defaultValue: 'View Less' })
    : t('contracts:viewMore', { defaultValue: 'View More' });

  const monetaryValue = formatMoney(
    contract.budgetAmount,
    contract.budgetCurrency,
  );
  const createdBy = contract.requestorName?.trim() || '—';
  const createdAt = formatCreatedAt(contract.createdAt);

  return (
    <Card className={`${listEntityCardShell} ${tone.rail}`}>
      <div className="flex h-full min-h-0 flex-col">
        <div
          className="flex min-h-0 flex-1 cursor-pointer flex-col gap-2 p-3 pb-2 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40 sm:px-4 sm:pt-3 [&_*]:cursor-pointer"
          role="link"
          tabIndex={0}
          aria-label={detailLabel}
          onClick={onViewDetail}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onViewDetail();
            }
          }}
        >
          <div className="flex shrink-0 flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <p
                className="min-w-0 truncate font-mono text-xs text-brand-muted"
                title={contract.reference}
              >
                {contract.reference}
              </p>
              <RepositoryStatusBadge status={displayStatus} />
              {contract.hasLinked ? (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-brand-muted">
                  <LinkIcon className="h-3 w-3" aria-hidden />
                  {t('contractRepository:hasLinked')}
                </span>
              ) : null}
            </div>
          </div>

          <div className="min-h-0 flex-1">
            <div className={listEntityPrimaryGrid5}>
              <ListEntityFieldCell
                label={t('contracts:vendor')}
                value={contract.vendorName || '—'}
              />
              <ListEntityFieldCell
                label={t('contracts:department')}
                value={contract.department ?? '—'}
              />
              <ListEntityFieldCell
                label={t('contracts:contractStartDate')}
                value={formatDate(contract.startDate)}
              />
              <ListEntityFieldCell
                label={t('contracts:contractEndDate')}
                value={formatDate(contract.endDate)}
              />
              <ListEntityFieldCell
                label={t('contracts:contractValue')}
                value={monetaryValue || '—'}
              />
            </div>

            {expanded ? (
              <div className="mt-2 max-h-40 min-h-0 shrink-0 overflow-y-auto border-t border-brand-border pt-2">
                <div className={listEntityExtraGrid5}>
                  <ListEntityFieldCell
                    label={t('contractRepository:fields.title')}
                    value={contract.title}
                  />
                  <ListEntityFieldCell
                    label={t('contractRepository:fields.reference')}
                    value={contract.reference}
                  />
                  {contract.vendorCode ? (
                    <ListEntityFieldCell
                      label={t('contracts:vendor')}
                      value={contract.vendorCode}
                    />
                  ) : null}
                </div>
              </div>
            ) : null}
          </div>
        </div>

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
