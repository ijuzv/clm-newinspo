import { useNavigate } from '@tanstack/react-router';
import { useTranslation } from '@clm/language';
import { InformationCircleIcon } from '@heroicons/react/24/outline';
import { Button } from '../../form-builder/ui/button.js';

interface ProposalPendingClarificationsBannerProps {
  rfpSubmissionId: string;
  proposalId: string;
  pendingCount: number;
}

export function ProposalPendingClarificationsBanner({
  rfpSubmissionId,
  proposalId,
  pendingCount,
}: ProposalPendingClarificationsBannerProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();

  return (
    <div className="flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-4 dark:border-red-900 dark:bg-red-950/30">
      <InformationCircleIcon className="mt-0.5 h-5 w-5 flex-shrink-0 text-red-600 dark:text-red-400" />
      <div className="flex flex-1 items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <p className="text-sm font-medium text-red-900 dark:text-red-200">
            {t('proposals:clarifications.pending.title', {
              defaultValue: `You have ${pendingCount} pending clarification${pendingCount !== 1 ? 's' : ''} to respond to`,
            })}
          </p>
          <p className="text-xs text-brand-ink/70">
            {t('proposals:clarifications.pending.description', {
              defaultValue: 'Please edit your proposal and answer the questions to proceed.',
            })}
          </p>
        </div>
        <Button
          variant="success"
          size="sm"
          onClick={() =>
            navigate({
              to: '/proposals/$proposalId/edit-under-review',
              params: { proposalId },
            })
          }
        >
          {t('proposals:actions.editProposal', { defaultValue: 'Edit Proposal' })}
        </Button>
      </div>
    </div>
  );
}
