import { useState } from 'react';
import { useTranslation } from '@clm/language';
import { ConfirmDialog } from '../../../components/ConfirmDialog.js';
import { umTextareaClass } from '../../user-management/components/shared/um-styles.js';

export function ProposalReasonDialog({
  open,
  kind,
  pending,
  onOpenChange,
  onConfirm,
}: {
  open: boolean;
  kind: 'decline' | 'withdraw' | null;
  pending?: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (reason: string) => void;
}) {
  const { t } = useTranslation();
  const [reason, setReason] = useState('');
  const [touched, setTouched] = useState(false);
  const trimmed = reason.trim();
  const showRequiredError = touched && !trimmed;
  const reasonLabel =
    kind === 'withdraw'
      ? t('proposals:withdraw.reasonLabel', {
          defaultValue: 'Reason for withdrawing',
        })
      : t('proposals:decline.reasonLabel', {
          defaultValue: 'Reason for declining',
        });

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          setReason('');
          setTouched(false);
        }
        onOpenChange(next);
      }}
      title={
        kind === 'withdraw'
          ? t('proposals:withdraw.button', { defaultValue: 'Withdraw' })
          : t('proposals:decline.button', { defaultValue: 'Decline' })
      }
      description={
        <>
          {reasonLabel}
          <span className="text-danger ms-0.5" aria-hidden>
            *
          </span>
        </>
      }
      confirmLabel={t('common:confirm', { defaultValue: 'Confirm' })}
      cancelLabel={t('common:cancel')}
      variant="destructive"
      confirmDisabled={pending}
      onConfirm={() => {
        setTouched(true);
        if (!trimmed) return false;
        onConfirm(trimmed);
        return true;
      }}
    >
      <div className="space-y-1">
        <textarea
          className={`${umTextareaClass} ${
            showRequiredError ? 'border-danger' : ''
          }`}
          rows={4}
          required
          aria-required="true"
          aria-invalid={showRequiredError}
          value={reason}
          onBlur={() => setTouched(true)}
          onChange={(event) => setReason(event.target.value)}
        />
        {showRequiredError ? (
          <p className="text-xs text-danger">
            {t('proposals:form.fieldRequired', {
              defaultValue: 'This field is required.',
            })}
          </p>
        ) : null}
      </div>
    </ConfirmDialog>
  );
}
