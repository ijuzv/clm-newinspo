import React from 'react';
import { useTranslation } from '@clm/language';
import {
  ListEntityFieldCell,
  listEntityCardShell,
  listEntityPrimaryGrid6,
} from '../../../components/list-entity-card.js';
import { Card } from '../../form-builder/ui/card.js';
import { repositoryLifecycleTone } from '../lib/repository-lifecycle-tone.js';
import type { RepositoryLinkedItem } from '../lib/repository-types.js';
import { formatAppDate } from '../../../lib/datetime/format-app-date.js';
import { RepositoryStatusBadge } from './repository-status-badge.js';

function formatMoney(amount: number | null, currency: string | null) {
  if (amount == null) return '—';
  return new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency: currency || 'USD',
    maximumFractionDigits: 0,
  }).format(amount);
}

function formatDate(iso: string | null) {
  return formatAppDate(iso);
}

function RenewalChildCard({
  child,
  onOpen,
}: {
  child: RepositoryLinkedItem;
  onOpen: () => void;
}): React.ReactElement {
  const { t } = useTranslation();
  const tone = repositoryLifecycleTone(child.lifecycleStatus);
  const detailLabel = t('contracts:viewDetail', {
    defaultValue: 'View detail',
  });

  return (
    <Card className={`${listEntityCardShell} ${tone.rail}`}>
      <div
        className="flex cursor-pointer flex-col gap-2 px-3 py-2.5 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40 sm:px-3.5"
        role="link"
        tabIndex={0}
        aria-label={detailLabel}
        onClick={onOpen}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onOpen();
          }
        }}
      >
        <div className="flex shrink-0 items-center justify-between gap-3">
          <p
            className="min-w-0 truncate font-mono text-[11px] text-brand-muted"
            title={child.reference}
          >
            {child.reference}
          </p>
          <RepositoryStatusBadge status={child.lifecycleStatus} />
        </div>

        <div className={listEntityPrimaryGrid6}>
          <ListEntityFieldCell
            label={t('contracts:contractName', { defaultValue: 'Name' })}
            value={child.title || '—'}
          />
          <ListEntityFieldCell
            label={t('contracts:vendor')}
            value={child.vendorName?.trim() || '—'}
          />
          <ListEntityFieldCell
            label={t('contracts:department')}
            value={child.department?.trim() || '—'}
          />
          <ListEntityFieldCell
            label={t('contracts:contractStartDate', {
              defaultValue: 'Start date',
            })}
            value={formatDate(child.startDate)}
          />
          <ListEntityFieldCell
            label={t('contractRepository:fields.expiry')}
            value={formatDate(child.endDate)}
          />
          <ListEntityFieldCell
            label={t('contractRepository:fields.budget')}
            value={formatMoney(child.budgetAmount, child.budgetCurrency)}
          />
        </div>
      </div>
    </Card>
  );
}

export function RepositoryRenewalsSection({
  items,
  onOpen,
}: {
  items: RepositoryLinkedItem[];
  onOpen: (id: string) => void;
}): React.ReactElement | null {
  const { t } = useTranslation();
  if (items.length <= 1) return null;

  return (
    <section className="space-y-2 pb-6">
      <h2 className="text-sm font-semibold text-foreground">
        {t('contractRepository:linkedContracts', {
          defaultValue: 'Linked contracts',
        })}
      </h2>
      <div className="grid grid-cols-1 gap-4">
        {items.map((child) => (
          <RenewalChildCard
            key={child.id}
            child={child}
            onOpen={() => onOpen(child.id)}
          />
        ))}
      </div>
    </section>
  );
}
