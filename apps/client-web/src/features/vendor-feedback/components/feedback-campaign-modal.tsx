import { Button, Modal, useOverlayState } from '@heroui/react';
import { useTranslation } from '@clm/language';
import type { VendorFeedbackVendor } from '../lib/types.js';
import { FeedbackRequestForm } from './feedback-request-form.js';

type Props = {
  open: boolean;
  onClose: () => void;
  vendors: VendorFeedbackVendor[];
  defaultClient: string;
};

export function FeedbackCampaignModal({
  open,
  onClose,
  vendors,
  defaultClient,
}: Props) {
  const { t } = useTranslation();
  const state = useOverlayState({
    isOpen: open,
    onOpenChange: (next) => {
      if (!next) onClose();
    },
  });

  if (!open) return null;

  return (
    <Modal state={state}>
      <Modal.Backdrop
        isDismissable
        className="z-[1100] bg-black/50"
        shouldCloseOnInteractOutside={(el) =>
          !el.closest('[data-multiselect-menu]')
        }
      >
        <Modal.Container size="lg" className="z-[1100]">
          <Modal.Dialog className="relative flex max-h-[min(92vh,720px)] max-w-3xl flex-col overflow-visible bg-clm-surface shadow-2xl">
            <Modal.Header className="shrink-0">
              <Modal.Heading className="text-start text-lg font-semibold text-foreground">
                {t('vendorFeedback:form.title')}
              </Modal.Heading>
              <p className="mt-1 text-sm text-brand-muted">
                {t('vendorFeedback:form.description')}
              </p>
            </Modal.Header>
            <Modal.Body className="min-h-0 flex-1 overflow-y-auto overflow-x-visible">
              <FeedbackRequestForm
                bare
                vendors={vendors}
                defaultClient={defaultClient}
                onSuccess={onClose}
              />
            </Modal.Body>
            <Modal.Footer className="shrink-0">
              <Button variant="outline" onPress={onClose}>
                {t('common:cancel')}
              </Button>
            </Modal.Footer>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal>
  );
}
