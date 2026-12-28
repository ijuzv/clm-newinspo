import { Link } from '@tanstack/react-router';
import { useTranslation } from '@clm/language';
import { ChevronRightIcon } from '@heroicons/react/24/outline';
import type { ProposalRow } from '../api/types.js';
import { proposalsApi } from '../api/proposals-api.js';
import {
  proposalCodeLabel,
  proposalDisplayDate,
  proposalRfpLabel,
  proposalRfpTitle,
  proposalVendorName,
} from '../lib/proposal-display.js';
import { formatDate } from '../lib/format.js';
import { ProposalStatusBadge } from './proposal-status-badge.js';

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <p className="text-[11px] font-medium text-brand-muted">{label}</p>
      <p className="truncate text-sm text-foreground" title={value}>
        {value}
      </p>
    </div>
  );
}

export function ProposalListRow({
  proposal,
  vendorList,
  listSearch,
}: {
  proposal: ProposalRow;
  vendorList?: boolean;
  listSearch?: {
    page?: number;
    pageSize?: number;
    status?: string;
  };
}) {
  const { t } = useTranslation();
  const title = vendorList
    ? `${proposalRfpLabel(proposal)} · ${proposalRfpTitle(proposal)}`
    : proposalVendorName(proposal);

  const handleClick = async () => {
    try {
      await proposalsApi.markViewed(proposal.id);
    } catch (err) {
      // Silently fail - marking as viewed is non-critical
      console.error('Failed to mark proposal as viewed', err);
    }
  };

  return (
    <Link
      to="/proposals/view/$proposalId"
      params={{ proposalId: proposal.id }}
      search={listSearch}
      className="clm-entity-list-row outline-none focus-visible:ring-2 focus-visible:ring-primary"
      onClick={handleClick}
    >
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="min-w-0 truncate font-[family-name:var(--font-display)] text-base font-semibold text-brand-ink">
            {title}
          </p>
          <ProposalStatusBadge status={proposal.status} />
        </div>
        {vendorList ? null : (
          <p className="mt-0.5 truncate text-sm text-brand-ink/55">
            <span className="font-mono text-brand">{proposalCodeLabel(proposal)}</span>
            <span className="text-brand-ink/35"> · </span>
            {proposalRfpLabel(proposal)}
            <span className="text-brand-ink/35"> · </span>
            {proposalRfpTitle(proposal)}
          </p>
        )}
        <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3 lg:grid-cols-6">
          {vendorList ? (
            <Fact label={t('proposals:list.code')} value={proposalCodeLabel(proposal)} />
          ) : (
            <Fact label={t('proposals:list.vendor')} value={proposalVendorName(proposal)} />
          )}
          <Fact
            label={t('proposals:list.amount')}
            value={proposal.currency && proposal.proposalAmount
              ? `${proposal.currency} ${proposal.proposalAmount}`
              : '—'}
          />
          <Fact
            label={t('proposals:list.date')}
            value={formatDate(proposalDisplayDate(proposal))}
          />
          <Fact
            label={t('proposals:list.deadline')}
            value={formatDate(proposal.rfpSubmissions?.submissionDeadline)}
          />
          <Fact
            label={t('proposals:list.department', { defaultValue: 'Department' })}
            value={proposal.rfpSubmissions?.departmentName || '—'}
          />
          <Fact
            label={t('proposals:list.createdBy')}
            value={proposal.rfpSubmissions?.createdByName || '—'}
          />
        </div>
      </div>
      <ChevronRightIcon className="mt-1 h-4 w-4 shrink-0 text-brand-ink/35" />
    </Link>
  );
}
