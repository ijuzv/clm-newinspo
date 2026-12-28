import { Link } from '@tanstack/react-router';
import { useTranslation } from '@clm/language';
import { PROPOSAL_STATUS, RFP_STATUS } from '@clm/workflow';
import { CheckBadgeIcon } from '@heroicons/react/24/outline';
import { Button } from '../../form-builder/ui/button.js';
import type { ProposalListItem } from '../../rfp-management/lib/types.js';

type Props = {
  proposal: ProposalListItem;
  onSelect?: (proposal: ProposalListItem) => void;
  onRaiseContract?: (rfpId: string) => void;
  onFillResponse?: (proposal: ProposalListItem) => void;
  selectPending?: boolean;
  raisePending?: boolean;
  /** Reserved for denser layouts; actions stay size sm. */
  compact?: boolean;
  /** Hide Open RFP when the parent RFP group already exposes it. */
  showOpenRfp?: boolean;
};

export function ProposalQuickActions({
  proposal,
  onSelect,
  onRaiseContract,
  onFillResponse,
  selectPending,
  raisePending,
  showOpenRfp = true,
}: Props) {
  const { t } = useTranslation();
  const canFill =
    proposal.status === 'invited' || proposal.status === 'in_progress';
  const canSelect = proposal.status === PROPOSAL_STATUS.SUBMITTED && onSelect;
  const isWinner = proposal.status === PROPOSAL_STATUS.SELECTED;
  const canRaise =
    isWinner &&
    proposal.rfpStatus === RFP_STATUS.AWARDED &&
    proposal.rfpSelectedProposalId === proposal.id &&
    onRaiseContract;

  return (
    <div
      className="flex flex-wrap items-center justify-end gap-2"
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => e.stopPropagation()}
    >
      {showOpenRfp ? (
        <Button size="sm" variant="outline" asChild>
          <Link
            to="/rfp-management/$rfpId"
            params={{ rfpId: proposal.rfpId }}
          >
            {t('proposals:actions.openRfp')}
          </Link>
        </Button>
      ) : null}

      {canFill && onFillResponse ? (
        <Button
          size="sm"
          variant="secondary"
          onClick={() => onFillResponse(proposal)}
        >
          {t('proposals:actions.fillResponse')}
        </Button>
      ) : null}

      {canSelect ? (
        <Button
          size="sm"
          disabled={selectPending}
          onClick={() => onSelect(proposal)}
        >
          {t('rfp:actions.selectVendor')}
        </Button>
      ) : null}

      {canRaise ? (
        <Button
          size="sm"
          disabled={raisePending}
          onClick={() => onRaiseContract(proposal.rfpId)}
        >
          {t('rfp:actions.raiseContract')}
        </Button>
      ) : null}

      {isWinner ? (
        <span className="inline-flex items-center gap-1 text-sm font-medium text-emerald-700 dark:text-emerald-300">
          <CheckBadgeIcon className="h-4 w-4" aria-hidden />
          {t('rfp:selectedVendor')}
        </span>
      ) : null}
    </div>
  );
}
