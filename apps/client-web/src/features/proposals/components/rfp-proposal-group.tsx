import type { ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import { useTranslation } from '@clm/language';
import { PROPOSAL_STATUS, RFP_STATUS } from '@clm/workflow';
import { Button } from '../../form-builder/ui/button.js';
import { RfpStatusBadge } from '../../rfp-management/components/rfp-badges.js';
import type {
  ProposalListItem,
  RfpProcessStatus,
} from '../../rfp-management/lib/types.js';

type Props = {
  rfpId: string;
  reference: string;
  title: string;
  status: RfpProcessStatus;
  proposals: ProposalListItem[];
  raisePending?: boolean;
  onRaiseContract?: (rfpId: string) => void;
  children: ReactNode;
};

export function RfpProposalGroup({
  rfpId,
  reference,
  title,
  status,
  proposals,
  raisePending,
  onRaiseContract,
  children,
}: Props) {
  const { t } = useTranslation();
  const submitted = proposals.filter(
    (p) => p.status === PROPOSAL_STATUS.SUBMITTED,
  ).length;
  const selected = proposals.find((p) => p.status === PROPOSAL_STATUS.SELECTED);
  const canRaise =
    status === RFP_STATUS.AWARDED &&
    selected != null &&
    onRaiseContract != null;

  return (
    <section
      className="overflow-hidden rounded-xl border border-brand-border bg-clm-surface shadow-[var(--clm-shadow-sm)]"
      aria-labelledby={`rfp-group-${rfpId}`}
    >
      <div className="flex min-w-0">
        <div className="w-1 shrink-0 bg-brand" aria-hidden />
        <div className="min-w-0 flex-1">
          <header className="flex flex-wrap items-start justify-between gap-3 border-b border-brand-border bg-linear-to-r from-brand-hover to-clm-surface px-4 py-3.5 sm:px-5">
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-bold uppercase tracking-widest text-brand">
                {t('proposals:rfpGroupLabel')}
              </p>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <Link
                  id={`rfp-group-${rfpId}`}
                  to="/rfp-management/$rfpId"
                  params={{ rfpId }}
                  className="font-mono text-sm font-semibold text-brand-ink hover:text-brand"
                >
                  {reference}
                </Link>
                <RfpStatusBadge status={status} />
              </div>
              <h3 className="mt-1 text-lg font-semibold leading-snug text-brand-ink">
                {title}
              </h3>
              <p className="mt-1.5 text-xs text-brand-ink/55">
                {t('proposals:proposalCount', { count: proposals.length })}
                <span className="text-brand-ink/35"> · </span>
                {t('proposals:submittedCount', { count: submitted })}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" variant="outline" asChild>
                <Link to="/rfp-management/$rfpId" params={{ rfpId }}>
                  {t('proposals:actions.openRfp')}
                </Link>
              </Button>
              {canRaise ? (
                <Button
                  size="sm"
                  disabled={raisePending}
                  onClick={() => onRaiseContract(rfpId)}
                >
                  {t('rfp:actions.raiseContract')}
                </Button>
              ) : null}
            </div>
          </header>
          <div className="p-4 sm:p-5">{children}</div>
        </div>
      </div>
    </section>
  );
}

export function groupProposalsByRfp(proposals: ProposalListItem[]) {
  const map = new Map<string, ProposalListItem[]>();
  for (const p of proposals) {
    const list = map.get(p.rfpId) ?? [];
    list.push(p);
    map.set(p.rfpId, list);
  }
  return [...map.entries()].sort((a, b) =>
    (b[1][0]?.rfpReference ?? '').localeCompare(a[1][0]?.rfpReference ?? ''),
  );
}
