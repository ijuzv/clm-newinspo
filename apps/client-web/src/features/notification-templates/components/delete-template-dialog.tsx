import { AlertDialog, Button } from '@heroui/react';
import { useTranslation } from '@clm/language';
import type { NotificationTemplateListItem } from '../api/types.js';

type Props = {
  template: NotificationTemplateListItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
  isPending?: boolean;
};

export function DeleteTemplateDialog({
  template,
  open,
  onOpenChange,
  onConfirm,
  isPending,
}: Props) {
  const { t } = useTranslation();

  return (
    <AlertDialog
      isOpen={open}
      onOpenChange={(v) => {
        if (!v) onOpenChange(false);
      }}
    >
      <AlertDialog.Backdrop className="bg-overlay/50 backdrop-blur-[1px]">
        <AlertDialog.Container>
          <AlertDialog.Dialog className="border-brand-border bg-clm-surface overflow-hidden rounded-2xl border shadow-xl">
            <AlertDialog.Header className="border-brand-border border-b px-5 pt-5 pb-3">
              <AlertDialog.Heading className="text-base font-semibold">
                {t('notificationTemplates:deleteTitle')}
              </AlertDialog.Heading>
            </AlertDialog.Header>
            <AlertDialog.Body className="text-brand-ink/70 px-5 py-4 text-sm leading-relaxed">
              {t('notificationTemplates:deleteDescription', {
                name: template?.name ?? '',
              })}
            </AlertDialog.Body>
            <AlertDialog.Footer className="border-brand-border flex justify-end gap-2 border-t px-5 py-4">
              <Button
                variant="ghost"
                className="rounded-lg"
                onPress={() => onOpenChange(false)}
              >
                {t('notificationTemplates:deleteCancel')}
              </Button>
              <Button
                variant="danger"
                className="rounded-lg"
                isPending={isPending}
                onPress={onConfirm}
              >
                {t('notificationTemplates:deleteConfirm')}
              </Button>
            </AlertDialog.Footer>
          </AlertDialog.Dialog>
        </AlertDialog.Container>
      </AlertDialog.Backdrop>
    </AlertDialog>
  );
}
