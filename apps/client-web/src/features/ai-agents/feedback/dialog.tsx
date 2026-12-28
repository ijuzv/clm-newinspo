import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Button, Label, Modal } from '@heroui/react';
import { ChatBubbleLeftRightIcon } from '@heroicons/react/24/outline';
import { useTranslation } from '@clm/language';
import { StarScoreButtons } from '../../vendor-feedback/components/star-score-buttons.js';
import { umTextareaClass } from '../../user-management/components/shared/um-styles.js';
import {
  remindAskAiFeedback,
  submitAskAiFeedback,
} from './api.js';
import {
  subscribeAskAiFeedbackDue,
  type AskAiFeedbackQuestion,
} from './bus.js';

type Props = {
  questions: AskAiFeedbackQuestion[];
  onClosed: () => void;
};

function AskAiFeedbackDialog({ questions, onClosed }: Props) {
  const { t } = useTranslation('aiAgents');
  const [ratings, setRatings] = useState<Record<string, number>>({});
  const [comment, setComment] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const consumed = useRef(false);

  const allRated = useMemo(
    () => questions.every((q) => (ratings[q.id] ?? 0) >= 1),
    [questions, ratings],
  );

  async function consumeRemind() {
    if (consumed.current || pending) return;
    consumed.current = true;
    setPending(true);
    setError('');
    try {
      await remindAskAiFeedback();
      onClosed();
    } catch {
      consumed.current = false;
      setError(t('feedback.error'));
      setPending(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!allRated || consumed.current || pending) return;
    consumed.current = true;
    setPending(true);
    setError('');
    try {
      await submitAskAiFeedback({
        ratings: questions.map((q) => ({
          questionId: q.id,
          rating: ratings[q.id],
        })),
        feedbackComment: comment.trim() || undefined,
      });
      onClosed();
    } catch {
      consumed.current = false;
      setError(t('feedback.error'));
      setPending(false);
    }
  }

  return (
    <Modal isOpen>
      <Modal.Backdrop isDismissable={false} className="z-[1100] bg-black/50">
        <Modal.Container size="lg" className="z-[1100]">
          <Modal.Dialog className="relative flex max-h-[min(96vh,960px)] max-w-[40rem] flex-col overflow-visible bg-clm-surface shadow-2xl">
            <Modal.Header className="shrink-0 border-b border-indigo-200/90 bg-linear-to-r from-indigo-50 via-sky-50/90 to-white px-5 py-4 dark:from-indigo-950/40 dark:to-clm-surface">
              <div className="flex w-full items-center gap-3 sm:gap-4">
                <div
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-md"
                  aria-hidden
                >
                  <ChatBubbleLeftRightIcon className="h-5 w-5" />
                </div>
                <Modal.Heading className="text-start text-lg leading-snug font-semibold text-foreground">
                  {t('feedback.title')}
                </Modal.Heading>
              </div>
            </Modal.Header>
            <Modal.Body className="min-h-0 flex-1 overflow-y-auto p-5 sm:overflow-visible">
              <form
                id="ask-ai-feedback-form"
                className="space-y-4"
                onSubmit={(e) => void handleSubmit(e)}
              >
                {questions.map((q) => (
                  <div key={q.id}>
                    <Label>
                      <span className="text-sm text-foreground">
                        {q.feedbackQuestion}
                      </span>
                    </Label>
                    <StarScoreButtons
                      value={ratings[q.id] ?? 0}
                      onChange={(n) =>
                        setRatings((prev) => ({ ...prev, [q.id]: n }))
                      }
                    />
                  </div>
                ))}
                <div>
                  <Label>{t('feedback.comment')}</Label>
                  <textarea
                    className={`mt-1 ${umTextareaClass}`}
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder={t('feedback.commentPlaceholder')}
                  />
                </div>
                {error ? (
                  <p className="text-sm text-danger">{error}</p>
                ) : null}
              </form>
            </Modal.Body>
            <Modal.Footer className="shrink-0 gap-2 border-t border-brand-border px-5 py-3">
              <Button
                variant="ghost"
                isDisabled={pending}
                onPress={() => void consumeRemind()}
              >
                {t('feedback.remind')}
              </Button>
              <Button
                type="submit"
                form="ask-ai-feedback-form"
                isPending={pending}
                isDisabled={!allRated || pending}
              >
                {t('feedback.submit')}
              </Button>
            </Modal.Footer>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal>
  );
}

export function AskAiFeedbackHost() {
  const [questions, setQuestions] = useState<AskAiFeedbackQuestion[] | null>(
    null,
  );

  useEffect(() => subscribeAskAiFeedbackDue(setQuestions), []);

  if (!questions) return null;
  return (
    <AskAiFeedbackDialog
      questions={questions}
      onClosed={() => setQuestions(null)}
    />
  );
}
