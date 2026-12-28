import { useNavigate } from '@tanstack/react-router';
import { useTranslation } from '@clm/language';
import type { ProposalRow } from '../api/types.js';
import {
  proposalCodeLabel,
  proposalDisplayDate,
  proposalRfpLabel,
  proposalVendorName,
} from '../lib/proposal-display.js';
import { formatDate } from '../lib/format.js';
import { translateRfpStatus } from '../../rfp-management/lib/rfp-enum-i18n.js';
import { ProposalStatusBadge } from './proposal-status-badge.js';

export function ProposalTable({
  rows,
  listSearch,
}: {
  rows: ProposalRow[];
  listSearch?: {
    page?: number;
    pageSize?: number;
    status?: string;
  };
}) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();

  return (
    <div className="clm-scroll-table h-full min-h-0 flex-1 rounded-xl border border-brand-border">
      <table className="min-w-[56rem] text-start text-sm">
        <thead className="border-b border-brand-border text-xs uppercase text-brand-ink/55">
          <tr>
            <th className="px-3 py-2.5">{t('proposals:list.code')}</th>
            <th className="px-3 py-2.5">{t('proposals:list.vendor')}</th>
            <th className="px-3 py-2.5">{t('proposals:list.rfp')}</th>
            <th className="px-3 py-2.5">{t('proposals:list.status')}</th>
            <th className="px-3 py-2.5">{t('proposals:list.amount')}</th>
            <th className="px-3 py-2.5">{t('proposals:list.date')}</th>
            <th className="px-3 py-2.5">{t('proposals:list.representative')}</th>
            <th className="px-3 py-2.5">{t('proposals:list.deadline')}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((proposal) => (
            <tr
              key={proposal.id}
              className="cursor-pointer border-b border-brand-border/60 last:border-0 hover:bg-brand-hover/50"
              onClick={() =>
                void navigate({
                  to: '/proposals/view/$proposalId',
                  params: { proposalId: proposal.id },
                  search: listSearch,
                })
              }
            >
              <td className="px-3 py-2.5 font-mono text-xs text-primary">
                {proposalCodeLabel(proposal)}
              </td>
              <td className="px-3 py-2.5">
                <p className="font-medium text-brand-ink">
                  {proposalVendorName(proposal)}
                </p>
                <p className="text-xs text-brand-ink/50">
                  {proposal.organisations?.organisationCode ??
                    proposal.vendorRepresentativeEmail ??
                    '—'}
                </p>
              </td>
              <td className="px-3 py-2.5">
                {proposalRfpLabel(proposal)}
                {proposal.rfpSubmissions?.rfpStatus ? (
                  <p className="text-xs text-brand-ink/50">
                    {translateRfpStatus(
                      t,
                      proposal.rfpSubmissions.rfpStatus,
                    )}
                  </p>
                ) : null}
              </td>
              <td className="px-3 py-2.5">
                <ProposalStatusBadge status={proposal.status} />
              </td>
              <td className="px-3 py-2.5 tabular-nums">
                {proposal.currency && proposal.proposalAmount
                  ? `${proposal.currency} ${proposal.proposalAmount}`
                  : '—'}
              </td>
              <td className="px-3 py-2.5">
                {formatDate(proposalDisplayDate(proposal), i18n.language)}
              </td>
              <td className="px-3 py-2.5">
                {proposal.vendorRepresentativeName ?? '—'}
              </td>
              <td className="px-3 py-2.5">
                {formatDate(
                  proposal.rfpSubmissions?.submissionDeadline,
                  i18n.language,
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
