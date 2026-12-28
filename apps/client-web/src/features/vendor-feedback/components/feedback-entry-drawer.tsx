import { Button, Modal, useOverlayState } from '@heroui/react';
import { useTranslation } from '@clm/language';
import type { VendorFeedbackEntry } from '../lib/types.js';
import {
  FeedbackAiAnalysisSection,
  FeedbackFormResponsesSection,
  feedbackEntryToAnalysis,
  feedbackEntryToFormValues,
} from './feedback-response-detail.js';

type Props = {
  entry: VendorFeedbackEntry | null;
  onClose: () => void;
};

export function FeedbackEntryDrawer({ entry, onClose }: Props) {
  const { t } = useTranslation();
  const state = useOverlayState({
    isOpen: entry !== null,
    onOpenChange: (open) => !open && onClose(),
  });

  if (!entry) return null;

  return (
    <Modal state={state}>
      <Modal.Backdrop>
        <Modal.Container size="lg">
          <Modal.Dialog className="max-h-[88vh] max-w-3xl overflow-hidden bg-clm-surface">
            <Modal.Header className="border-b border-brand-border bg-clm-surface dark:border-indigo-900/40 dark:bg-linear-to-r dark:from-indigo-950/40 dark:to-sky-950/30">
              <Modal.Heading>
                {t('vendorSentiment:drawer.title')} — {entry.reviewerName}
              </Modal.Heading>
              <p className="text-sm font-medium text-indigo-700 dark:text-indigo-300">
                {entry.vendorName} · {entry.contractReference}
              </p>
            </Modal.Header>
            <Modal.Body className="overflow-y-auto p-5">
              <div className="grid gap-5 md:grid-cols-[1.4fr_1fr]">
                <FeedbackFormResponsesSection
                  values={feedbackEntryToFormValues(entry)}
                />
                <FeedbackAiAnalysisSection
                  analysis={feedbackEntryToAnalysis(entry)}
                />
              </div>
            </Modal.Body>
            <Modal.Footer>
              <Button variant="primary" onPress={onClose}>
                {t('vendorSentiment:drawer.close')}
              </Button>
            </Modal.Footer>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal>
  );
}
