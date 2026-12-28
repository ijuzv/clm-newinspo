import { AlertDialog, Button } from '@heroui/react';
import { useTranslation } from '@clm/language';

export function ConfirmInactiveDialog({
  open,
  title,
  body,
  onConfirm,
  onClose,
  loading,
  confirmLabel,
}: {
  open: boolean;
  title: string;
  body: string;
  onConfirm: () => void | Promise<void>;
  onClose: () => void;
  loading?: boolean;
  confirmLabel?: string;
}) {
  const { t } = useTranslation();

  async function handleConfirm() {
    await onConfirm();
  }

  return (
    <AlertDialog
      isOpen={open}
      onOpenChange={(v) => {
        if (!v) onClose();
      }}
    >
      <AlertDialog.Backdrop className="bg-black/40 backdrop-blur-[1px]">
        <AlertDialog.Container>
          <AlertDialog.Dialog className="border-brand-border bg-clm-surface overflow-hidden rounded-2xl border shadow-xl">
            <AlertDialog.Header className="border-brand-border border-b px-5 pt-5 pb-3">
              <AlertDialog.Heading className="text-base font-semibold">
                {title}
              </AlertDialog.Heading>
            </AlertDialog.Header>
            <AlertDialog.Body className="text-brand-ink/70 px-5 py-4 text-sm leading-relaxed">
              {body}
            </AlertDialog.Body>
            <AlertDialog.Footer className="border-brand-border flex justify-end gap-2 border-t px-5 py-4">
              <Button
                variant="ghost"
                className="cursor-pointer rounded-lg"
                onPress={onClose}
              >
                {t('common:cancel')}
              </Button>
              <Button
                variant="danger"
                className="cursor-pointer rounded-lg"
                isPending={loading}
                onPress={() => void handleConfirm()}
              >
                {confirmLabel ?? t('userManagement:actions.setInactive')}
              </Button>
            </AlertDialog.Footer>
          </AlertDialog.Dialog>
        </AlertDialog.Container>
      </AlertDialog.Backdrop>
    </AlertDialog>
  );
}
