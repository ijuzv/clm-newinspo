import { useEffect, useState } from 'react';
import { Button, Modal, useOverlayState } from '@heroui/react';
import { InformationCircleIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { useTranslation } from '@clm/language';
import { umTextareaClass } from '../../user-management/components/shared/um-styles.js';

export function RejectNdaDialog({
  open,
  pending,
  onOpenChange,
  onConfirm,
}: {
  open: boolean;
  pending: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (reason: string) => void;
}) {
  const { t } = useTranslation();
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState('');
  const state = useOverlayState({
    isOpen: open,
    onOpenChange: (next) => {
      if (!next && !pending) onOpenChange(false);
    },
  });

  useEffect(() => {
    if (open) {
      setReason('');
      setReasonError('');
    }
  }, [open]);

  function submit() {
    const trimmed = reason.trim();
    if (!trimmed) {
      setReasonError(t('vendors:nda.rejectionRequired'));
      return;
    }
    onConfirm(trimmed);
  }

  if (!open) return null;

  return (
    <Modal state={state}>
      <Modal.Backdrop isDismissable={!pending} className="z-[1200] bg-black/50">
        <Modal.Container
          placement="center"
          className="z-[1200] mx-3 w-full max-w-lg sm:mx-auto"
        >
          <Modal.Dialog className="relative flex max-h-[min(92vh,640px)] w-full flex-col overflow-hidden rounded-2xl border border-brand-border bg-clm-surface shadow-2xl">
            <Modal.Header className="shrink-0 border-b border-brand-border px-4 py-3 sm:px-5">
              <div className="flex w-full items-center justify-between gap-3">
                <Modal.Heading className="min-w-0 text-start text-base font-semibold text-foreground sm:text-lg">
                  {t('vendors:nda.rejectTitle')}
                </Modal.Heading>
                <Button
                  type="button"
                  variant="ghost"
                  isIconOnly
                  className="h-8 w-8 shrink-0"
                  isDisabled={pending}
                  aria-label={t('common:close')}
                  onPress={() => onOpenChange(false)}
                >
                  <XMarkIcon className="h-5 w-5" aria-hidden />
                </Button>
              </div>
            </Modal.Header>

            <Modal.Body className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-5">
              <div
                className="flex items-start gap-2 rounded-lg border border-sky-200 border-s-4 border-s-sky-400 bg-sky-50 px-3 py-2 text-sm leading-snug text-sky-950 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-100"
                role="status"
              >
                <InformationCircleIcon
                  className="mt-0.5 h-4 w-4 shrink-0 text-sky-600"
                  aria-hidden
                />
                <p>{t('vendors:nda.rejectDescription')}</p>
              </div>
              <label className="block space-y-1.5">
                <span className="text-sm font-medium">
                  {t('vendors:nda.rejectionReason')}{' '}
                  <span className="text-danger">*</span>
                </span>
                <textarea
                  value={reason}
                  onChange={(event) => {
                    setReason(event.target.value);
                    setReasonError('');
                  }}
                  rows={4}
                  disabled={pending}
                  aria-invalid={Boolean(reasonError)}
                  className={umTextareaClass}
                />
                {reasonError ? (
                  <span className="text-sm text-danger">{reasonError}</span>
                ) : null}
              </label>
            </Modal.Body>

            <Modal.Footer className="flex shrink-0 flex-row items-center justify-between gap-2 border-t border-brand-border px-4 py-3 sm:px-5">
              <Button
                variant="outline"
                isDisabled={pending}
                onPress={() => onOpenChange(false)}
              >
                {t('common:cancel')}
              </Button>
              <Button
                variant="danger"
                isDisabled={pending}
                isPending={pending}
                onPress={submit}
              >
                {t('vendors:actions.rejectNda')}
              </Button>
            </Modal.Footer>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal>
  );
}
