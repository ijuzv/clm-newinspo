import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Modal, Button, useOverlayState } from '@heroui/react';
import { useTranslation } from '@clm/language';
import {
  CalendarDaysIcon,
  ChatBubbleLeftRightIcon,
} from '@heroicons/react/24/outline';
import type { PendingFeedbackPrompt } from '../lib/types.js';
import { analyzeFeedback } from '../lib/analyze-feedback.js';
import { FeedbackAiAnalysisSection } from './feedback-response-detail.js';
import { FeedbackFormFields } from './feedback-form-fields.js';

export type FeedbackSubmitPayload = {
  overallSatisfaction: number;
  vendorResponsiveness: number;
  areasOfConcern: string;
  comment: string;
};

type Props = {
  prompt: PendingFeedbackPrompt;
  onDismiss: () => void;
  onSubmit: (payload: FeedbackSubmitPayload) => Promise<void>;
  isPending: boolean;
  /** `lg` = default popup; `full` = reopen from notifications bell. */
  size?: 'lg' | 'full';
};

export function FeedbackSubmitModal({
  prompt,
  onDismiss,
  onSubmit,
  isPending,
  size = 'lg',
}: Props) {
  const { t } = useTranslation();
  const [overallSatisfaction, setOverallSatisfaction] = useState(4);
  const [vendorResponsiveness, setVendorResponsiveness] = useState(4);
  const [areasOfConcern, setAreasOfConcern] = useState('');
  const [comment, setComment] = useState('');

  const state = useOverlayState({
    defaultOpen: true,
    onOpenChange: (next) => {
      if (!next && !isPending) onDismiss();
    },
  });

  useEffect(() => {
    setOverallSatisfaction(4);
    setVendorResponsiveness(4);
    setAreasOfConcern('');
    setComment('');
  }, [prompt.requestId]);

  const formValues = useMemo(
    () => ({
      overallSatisfaction,
      vendorResponsiveness,
      areasOfConcern,
      comment,
    }),
    [overallSatisfaction, vendorResponsiveness, areasOfConcern, comment],
  );

  function patchForm(patch: Partial<typeof formValues>) {
    if (patch.overallSatisfaction !== undefined) {
      setOverallSatisfaction(patch.overallSatisfaction);
    }
    if (patch.vendorResponsiveness !== undefined) {
      setVendorResponsiveness(patch.vendorResponsiveness);
    }
    if (patch.areasOfConcern !== undefined)
      setAreasOfConcern(patch.areasOfConcern);
    if (patch.comment !== undefined) setComment(patch.comment);
  }

  const previewAnalysis = useMemo(
    () =>
      comment.trim() || areasOfConcern.trim()
        ? analyzeFeedback(formValues)
        : null,
    [formValues, comment, areasOfConcern],
  );

  const canSubmit = comment.trim().length > 0;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;
    await onSubmit(formValues);
    state.close();
  }

  return (
    <Modal state={state}>
      <Modal.Backdrop
        isDismissable={!isPending}
        className="z-[1100] bg-black/50"
      >
        <Modal.Container size={size} className="z-[1100]">
          <Modal.Dialog
            className={
              size === 'full'
                ? 'relative flex h-full max-h-none w-full max-w-none flex-col overflow-visible rounded-none bg-clm-surface shadow-2xl'
                : 'relative flex max-h-[min(92vh,720px)] max-w-3xl flex-col overflow-visible bg-clm-surface shadow-2xl'
            }
          >
            <Modal.Header className="shrink-0 border-b border-indigo-200/90 bg-linear-to-r from-indigo-50 via-sky-50/90 to-white px-5 py-4 dark:from-indigo-950/40 dark:to-clm-surface">
              <div className="flex w-full items-start gap-3 sm:gap-4">
                <div
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-md"
                  aria-hidden
                >
                  <ChatBubbleLeftRightIcon className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-[0.6875rem] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-300">
                    {t('vendorFeedback:prompt.title')}
                  </p>
                  <Modal.Heading className="text-start text-lg leading-snug font-semibold text-foreground">
                    {prompt.title}
                  </Modal.Heading>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 pt-0.5 text-xs text-brand-ink/70">
                    <span className="font-semibold text-brand-ink">
                      {prompt.vendorName}
                    </span>
                    <span className="hidden text-brand-ink/35 sm:inline">·</span>
                    <span className="font-mono text-brand-ink/80">
                      {prompt.contractReference}
                    </span>
                    {prompt.clientOrganization ? (
                      <>
                        <span className="hidden text-brand-ink/35 sm:inline">
                          ·
                        </span>
                        <span className="text-brand-muted">
                          {prompt.clientOrganization}
                        </span>
                      </>
                    ) : null}
                  </div>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[0.6875rem] font-semibold text-amber-900 dark:border-amber-800 dark:bg-amber-950/35 dark:text-amber-200">
                    <CalendarDaysIcon className="h-3.5 w-3.5" aria-hidden />
                    {t('vendorFeedback:prompt.due', { date: prompt.dueDate })}
                  </span>
                </div>
              </div>
            </Modal.Header>

            <Modal.Body
              className={
                size === 'full'
                  ? 'pointer-events-auto min-h-0 flex-1 overflow-y-auto overflow-x-visible overscroll-y-contain bg-clm-surface p-5 md:p-8'
                  : 'pointer-events-auto min-h-0 flex-1 overflow-y-auto overflow-x-visible overscroll-y-contain bg-clm-surface p-5'
              }
            >
              <div
                className={
                  size === 'full'
                    ? 'mx-auto grid w-full max-w-6xl gap-5 md:grid-cols-[1.4fr_1fr]'
                    : 'grid gap-5 md:grid-cols-[1.4fr_1fr]'
                }
              >
                <section className="rounded-xl border border-sky-100 bg-sky-50/30 p-4 dark:border-sky-900/40 dark:bg-sky-950/20">
                  <h4 className="mb-4 text-sm font-semibold text-sky-900 dark:text-sky-100">
                    {t('vendorSentiment:drawer.formResponses')}
                  </h4>
                  <form
                    id="vf-feedback-form"
                    className="space-y-4"
                    onSubmit={(e) => void handleSubmit(e)}
                  >
                    <FeedbackFormFields
                      values={formValues}
                      onChange={patchForm}
                      dropdownLayer="modal"
                    />
                  </form>
                </section>

                {previewAnalysis ? (
                  <FeedbackAiAnalysisSection analysis={previewAnalysis} />
                ) : (
                  <div className="flex h-full min-h-48 items-center justify-center rounded-xl border border-dashed border-brand-border bg-brand-hover/50 p-4 text-center text-xs text-brand-muted">
                    {t('vendorFeedback:preview.empty')}
                  </div>
                )}
              </div>
            </Modal.Body>

            <Modal.Footer className="shrink-0 gap-2 border-t border-brand-border bg-clm-surface px-5 py-3">
              <Button
                variant="ghost"
                isDisabled={isPending}
                onPress={() => state.close()}
              >
                {t('common:cancel')}
              </Button>
              <Button
                type="submit"
                form="vf-feedback-form"
                isPending={isPending}
                isDisabled={!canSubmit}
              >
                {t('vendorFeedback:prompt.submit')}
              </Button>
            </Modal.Footer>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal>
  );
}
