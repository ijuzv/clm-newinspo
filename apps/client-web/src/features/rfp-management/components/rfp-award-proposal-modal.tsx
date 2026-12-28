import { useEffect, useState } from 'react';
import { useTranslation } from '@clm/language';
import { ConfirmDialog } from '../../../components/ConfirmDialog.js';
import { Label } from '../../form-builder/ui/label.js';
import { Textarea } from '../../form-builder/ui/textarea.js';
import { toast } from '../../form-builder/lib/toast.js';
import { PROPOSAL_EVALUATION_ACTION } from '../api/proposal-evaluation-api.js';
import { useProposalEvaluationAction } from '../api/queries.js';
import { VendorIdentityCell } from './vendor-identity-cell.js';

/** Award modal opened from Proposals table Select / comparison Select. */
export function RfpAwardProposalModal({
  open,
  rfpId,
  proposalId,
  vendorName,
  vendorEmail,
  vendorLogoUrl,
  proposalNumber,
  onClose,
  onSuccess,
}: {
  open: boolean;
  rfpId: string;
  proposalId: string | null;
  vendorName: string;
  vendorEmail?: string | null;
  vendorLogoUrl?: string | null;
  proposalNumber: string;
  onClose: () => void;
  onSuccess?: () => void;
}) {
  const { t } = useTranslation();
  const [justification, setJustification] = useState('');
  const awardMutation = useProposalEvaluationAction(rfpId);

  useEffect(() => {
    if (open) setJustification('');
  }, [open, proposalId]);

  async function submit(): Promise<void> {
    if (!proposalId || !justification.trim() || awardMutation.isPending) return;
    try {
      const result = await awardMutation.mutateAsync({
        action: PROPOSAL_EVALUATION_ACTION.AWARD,
        proposalId,
        comments: justification.trim(),
      });
      toast.success(
        result.message ||
          t('rfp:sim.award.successToast', { defaultValue: 'RFP awarded' }),
      );
      setJustification('');
      onClose();
      onSuccess?.();
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : t('contracts:actionModal.submitFailed', {
              defaultValue: 'Action failed',
            }),
      );
    }
  }

  const pending = awardMutation.isPending;

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(isOpen) => {
        if (!isOpen) {
          setJustification('');
          onClose();
        }
      }}
      title={t('rfp:sim.award.confirmTitle', {
        defaultValue: 'Confirm award',
      })}
      description={t('rfp:sim.award.confirmLead', {
        vendor: vendorName,
        defaultValue:
          'Are you sure you want to award this RFP to {{vendor}}?',
      })}
      warning={t('rfp:sim.award.confirmWarning', {
        defaultValue:
          'The selected proposal will be marked as Selected, and all remaining proposals will be Rejected. This action cannot be undone from here.',
      })}
      confirmLabel={
        pending
          ? t('rfp:sim.award.awarding', { defaultValue: 'Awarding…' })
          : t('rfp:sim.award.confirmAction', {
              defaultValue: 'Confirm award',
            })
      }
      cancelLabel={t('rfp:sim.actions.cancel')}
      variant="success"
      confirmDisabled={!justification.trim() || pending}
      onConfirm={() => void submit()}
    >
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-4 rounded-lg border border-brand-border bg-brand-hover/80 p-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-brand-ink/55">
              {t('rfp:sim.award.selectedVendor', {
                defaultValue: 'Selected vendor',
              })}
            </p>
            <VendorIdentityCell
              name={vendorName}
              email={vendorEmail}
              logoUrl={vendorLogoUrl}
            />
          </div>
          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-brand-ink/55">
              {t('rfp:sim.award.selectedProposal', {
                defaultValue: 'Selected proposal',
              })}
            </p>
            <p className="text-sm font-medium text-foreground">
              {proposalNumber || '—'}
            </p>
          </div>
        </div>

        <div className="space-y-1.5">
          <Label
            htmlFor="award-justification"
            className="text-xs font-semibold uppercase tracking-wide text-foreground"
          >
            {t('rfp:sim.award.justification', {
              defaultValue: 'Award justification',
            })}{' '}
            <span className="text-danger" aria-hidden>
              *
            </span>
          </Label>
          <Textarea
            id="award-justification"
            rows={4}
            value={justification}
            disabled={pending}
            onChange={(e) => setJustification(e.target.value)}
            placeholder={t('rfp:sim.award.justificationPlaceholder', {
              defaultValue:
                'Explain why this vendor was selected (scores, price, fit…)',
            })}
          />
        </div>
      </div>
    </ConfirmDialog>
  );
}
