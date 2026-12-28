import { useState } from 'react';
import { ExclamationTriangleIcon } from '@heroicons/react/24/outline';
import { Button, Modal, toast, useOverlayState } from '@heroui/react';
import { useTranslation } from '@clm/language';
import {
  notifyLimitReached,
  type LimitNotifyType,
} from '../lib/support/limit-notify-api.js';

type Props = {
  open: boolean;
  onClose: () => void;
  /** SEAT = users, MEMORY = file upload storage */
  notifyType: LimitNotifyType;
  title: string;
  body: string;
  closeLabel?: string;
  supportLabel?: string;
};

/**
 * Shared capacity-limit dialog (seat / storage).
 * Support → POST /support/limit-notify; toast uses API `message`.
 */
export function CapacityLimitModal({
  open,
  onClose,
  notifyType,
  title,
  body,
  closeLabel,
  supportLabel,
}: Props) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const state = useOverlayState({
    isOpen: open,
    onOpenChange: (v) => {
      if (!v && !busy) onClose();
    },
  });

  async function onSupport() {
    if (busy) return;
    setBusy(true);
    try {
      const res = await notifyLimitReached(notifyType);
      toast.success(res.message);
      onClose();
    } catch (err) {
      toast.danger(
        err instanceof Error
          ? err.message
          : t('common:storageLimit.supportFailed'),
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal state={state}>
      <Modal.Backdrop isDismissable={!busy}>
        <Modal.Container className="mx-3 w-full max-w-md sm:mx-auto">
          <Modal.Dialog className="flex flex-col overflow-hidden rounded-2xl border border-brand-border bg-clm-surface shadow-xl">
            <Modal.Body className="px-5 pb-2 pt-6 sm:px-6">
              <div className="flex flex-col items-center gap-3 text-center sm:flex-row sm:items-start sm:gap-4 sm:text-start">
                <span
                  className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300"
                  aria-hidden
                >
                  <ExclamationTriangleIcon className="size-6" />
                </span>
                <div className="min-w-0 space-y-1.5">
                  <Modal.Heading className="text-lg font-semibold leading-snug text-foreground">
                    {title}
                  </Modal.Heading>
                  <p className="text-sm leading-relaxed text-brand-ink/70">
                    {body}
                  </p>
                </div>
              </div>
            </Modal.Body>
            <Modal.Footer className="flex flex-col-reverse gap-2 border-t border-brand-border px-5 py-3 sm:flex-row sm:justify-end sm:gap-2.5 sm:px-6">
              <Button
                variant="ghost"
                className="w-full cursor-pointer rounded-lg sm:w-auto"
                isDisabled={busy}
                onPress={onClose}
              >
                {closeLabel ?? t('common:close')}
              </Button>
              <Button
                variant="primary"
                className="w-full cursor-pointer rounded-lg sm:w-auto"
                isPending={busy}
                onPress={() => void onSupport()}
              >
                {supportLabel ?? t('common:storageLimit.support')}
              </Button>
            </Modal.Footer>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal>
  );
}
