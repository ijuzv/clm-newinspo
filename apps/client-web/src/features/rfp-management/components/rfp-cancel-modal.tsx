import { useState } from 'react';
import { useTranslation } from '@clm/language';
import { ConfirmDialog } from '../../../components/ConfirmDialog.js';
import { Label } from '../../form-builder/ui/label.js';
import { Textarea } from '../../form-builder/ui/textarea.js';
import { toast } from '../../form-builder/lib/toast.js';
import { RFP_TAB_PERMISSIONS } from '../../../lib/permissions/index.js';
import { useCancelRfp } from '../api/queries.js';

export function RfpCancelModal({
  open,
  rfpId,
  cancelType,
  onClose,
  onSuccess,
}: {
  open: boolean;
  rfpId: string;
  cancelType: 'requestor' | 'finalApprover';
  onClose: () => void;
  onSuccess?: () => void;
}) {
  const { t } = useTranslation();
  const [comments, setComments] = useState('');
  const cancelMutation = useCancelRfp(rfpId);

  const tabType =
    cancelType === 'requestor'
      ? RFP_TAB_PERMISSIONS.myRequest
      : RFP_TAB_PERMISSIONS.myApprovals;

  async function submit(): Promise<void> {
    const trimmed = comments.trim();
    if (!trimmed) return;
    try {
      const result = await cancelMutation.mutateAsync({
        type: cancelType,
        comments: trimmed,
        tabType,
      });
      toast.success(
        result.message ||
          t('rfp:actions.cancelSuccess', {
            defaultValue: 'RFP cancelled',
          }),
      );
      setComments('');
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
          setComments('');
          onClose();
        }
      }}
      title={t('rfp:actions.cancelRfp', { defaultValue: 'Cancel RFP' })}
      description={t('rfp:actions.cancelRfpBody', {
        defaultValue:
          'This will cancel the RFP. Please provide a reason before confirming.',
      })}
      warning={t('rfp:actions.cancelRfpWarning', {
        defaultValue: 'This action cannot be undone.',
      })}
      confirmLabel={t('rfp:actions.cancelConfirm', { defaultValue: 'OK' })}
      cancelLabel={t('rfp:sim.actions.cancel')}
      variant="destructive"
      confirmDisabled={!comments.trim() || cancelMutation.isPending}
      onConfirm={() => void submit()}
    >
      <div className="space-y-1.5">
        <Label htmlFor="cancel-rfp-comments">
          {t('rfp:actions.cancelReason', { defaultValue: 'Reason' })}
        </Label>
        <Textarea
          id="cancel-rfp-comments"
          rows={4}
          value={comments}
          onChange={(e) => setComments(e.target.value)}
          placeholder={t('rfp:actions.cancelReasonPlaceholder', {
            defaultValue: 'Enter cancellation reason…',
          })}
        />
      </div>
    </ConfirmDialog>
  );
}
