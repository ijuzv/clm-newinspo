import { useNavigate } from '@tanstack/react-router';
import { useTranslation } from '@clm/language';
import {
  ListEntityFieldCell,
  listEntityCardShell,
  listEntityPrimaryGrid5,
} from '../../../components/list-entity-card.js';
import { Card } from '../../form-builder/ui/card.js';
import type { ProposalRow } from '../api/types.js';
import {
  proposalCodeLabel,
  proposalDisplayDate,
  proposalRfpLabel,
  proposalVendorName,
} from '../lib/proposal-display.js';
import { proposalStatusTone } from '../lib/proposal-status-tone.js';
import { formatDate } from '../lib/format.js';
import { ProposalStatusBadge } from './proposal-status-badge.js';

export function ProposalCard({
  proposal,
  listSearch,
}: {
  proposal: ProposalRow;
  listSearch?: {
    page?: number;
    pageSize?: number;
    status?: string;
  };
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const tone = proposalStatusTone(proposal.status);
  const detailLabel = t('proposals:list.openDetail');

  function openDetail(): void {
    void navigate({
      to: '/proposals/view/$proposalId',
      params: { proposalId: proposal.id },
      search: listSearch,
    });
  }

  return (
    <Card
      className={`${listEntityCardShell} cursor-pointer ${tone.rail}`}
      role="link"
      tabIndex={0}
      aria-label={detailLabel}
      onClick={openDetail}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openDetail();
        }
      }}
    >
      <div className="flex min-h-0 flex-1 flex-col gap-2 p-3 sm:px-4 sm:pt-3">
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <p
            className="min-w-0 truncate font-mono text-xs text-brand-muted"
            title={proposalCodeLabel(proposal)}
          >
            {proposalCodeLabel(proposal)}
          </p>
          <ProposalStatusBadge status={proposal.status} />
        </div>

        <div className={listEntityPrimaryGrid5}>
          <ListEntityFieldCell
            label={t('proposals:list.vendor')}
            value={proposalVendorName(proposal)}
          />
          <ListEntityFieldCell
            label={t('proposals:list.rfp')}
            value={proposalRfpLabel(proposal)}
          />
          <ListEntityFieldCell
            label={t('proposals:list.date')}
            value={formatDate(proposalDisplayDate(proposal))}
          />
          <ListEntityFieldCell
            label={t('proposals:list.deadline')}
            value={formatDate(proposal.rfpSubmissions?.submissionDeadline)}
          />
          <ListEntityFieldCell
            label={t('proposals:list.amount')}
            value={
              proposal.currency && proposal.proposalAmount
                ? `${proposal.currency} ${proposal.proposalAmount}`
                : '—'
            }
          />
        </div>
      </div>

      <div className="mt-auto flex shrink-0 border-t border-brand-border px-3 py-2 sm:h-10 sm:items-center sm:px-4 sm:py-0">
        <p className="flex min-w-0 flex-col gap-0.5 text-xs text-brand-muted sm:flex-row sm:items-center sm:gap-3">
          <span className="truncate">
            {t('proposals:list.createdAt', { defaultValue: 'Created At' })}:{' '}
            {formatDate(proposalDisplayDate(proposal))}
          </span>
          <span
            className="hidden h-3 w-px shrink-0 bg-brand-border sm:block"
            aria-hidden
          />
          <span className="truncate">
            {t('proposals:list.createdBy', { defaultValue: 'Created By' })}:{' '}
            {proposal.rfpSubmissions?.createdByName ||
              proposalVendorName(proposal)}
          </span>
        </p>
      </div>
    </Card>
  );
}
