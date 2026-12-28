import { useState } from 'react';
import { useTranslation } from '@clm/language';
import { ConfirmDialog } from '../../../components/ConfirmDialog.js';
import { Label } from '../../form-builder/ui/label.js';
import { Textarea } from '../../form-builder/ui/textarea.js';
import { toast } from '../../form-builder/lib/toast.js';
import { useEscalateFinalAward } from '../api/queries.js';

export function RfpEscalateFinalAwardModal({
  open,
  rfpId,
  onClose,
  onSuccess,
}: {
  open: boolean;
  rfpId: string;
  onClose: () => void;
  onSuccess?: () => void;
}) {
  const { t } = useTranslation();
  const [comment, setComment] = useState('');
  const escalateMutation = useEscalateFinalAward(rfpId);

  async function submit(): Promise<void> {
    try {
      await escalateMutation.mutateAsync(comment);
      toast.success(
        t('rfp:actions.escalateFinalAwardSuccess', {
          defaultValue: 'Final approver notified.',
        }),
      );
      setComment('');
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

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(isOpen) => {
        if (!isOpen) {
          setComment('');
          onClose();
        }
      }}
      title={t('rfp:actions.escalateFinalAward', {
        defaultValue: 'Escalate final award',
      })}
      description={t('rfp:actions.escalateFinalAwardBody', {
        defaultValue:
          'Send a reminder to the final approver to complete vendor selection and award.',
      })}
      confirmLabel={t('rfp:actions.escalateFinalAwardConfirm', {
        defaultValue: 'Send escalation',
      })}
      cancelLabel={t('rfp:sim.actions.cancel')}
      variant="default"
      confirmDisabled={escalateMutation.isPending}
      onConfirm={() => void submit()}
    >
      <div className="space-y-1.5">
        <Label htmlFor="escalate-final-award-comment">
          {t('rfp:actions.escalateFinalAwardComment', {
            defaultValue: 'Comment (optional)',
          })}
        </Label>
        <Textarea
          id="escalate-final-award-comment"
          rows={3}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder={t('rfp:actions.escalateFinalAwardCommentPlaceholder', {
            defaultValue: 'Add a note for the final approver…',
          })}
        />
      </div>
    </ConfirmDialog>
  );
}
