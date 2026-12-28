import { Button, Modal, useOverlayState } from '@heroui/react';
import type { SubmissionAnalysis } from '../api/types.js';
import {
  SENTIMENT_BAR,
  SENTIMENT_PANEL,
} from '../lib/sentiment-tones.js';
import { SentimentBadge } from './SentimentBadge.js';

function formatDisplayValue(
  displayValue: string | string[] | boolean | null,
): string {
  if (displayValue === null) return '—';
  if (typeof displayValue === 'boolean') return displayValue ? 'Yes' : 'No';
  if (Array.isArray(displayValue)) return displayValue.join(', ');
  return displayValue;
}

type SubmissionDrawerProps = {
  submission: SubmissionAnalysis | null;
  onClose: () => void;
  labels: {
    title: string;
    formResponses: string;
    aiAnalysis: string;
    rationale: string;
    keyPhrases: string;
    category: string;
    confidence: string;
    advisory: string;
    close: string;
    redacted: string;
  };
};

export function SubmissionDrawer({
  submission,
  onClose,
  labels,
}: SubmissionDrawerProps) {
  const state = useOverlayState({
    isOpen: submission !== null,
    onOpenChange: (open) => !open && onClose(),
  });

  if (!submission) return null;

  return (
    <Modal state={state}>
      <Modal.Backdrop>
        <Modal.Container>
          <Modal.Dialog className="max-h-[88vh] max-w-3xl">
            <Modal.Header className="border-b border-brand-border bg-gradient-to-r from-[#EEF2FF] to-brand-hover dark:from-brand/20 dark:to-clm-surface p-1.5 rounded-lg">
              <Modal.Heading>
                {labels.title} — {submission.submitter.displayName}
              </Modal.Heading>
              <p className="text-sm font-medium text-brand dark:text-brand-accent">
                {submission.submitter.jobTitle}
              </p>
            </Modal.Header>
            <Modal.Body className="overflow-y-auto p-5">
              <div className="grid gap-5 md:grid-cols-[1.4fr_1fr]">
                <section className="space-y-3">
                  <h4 className="text-sm font-semibold text-brand-ink/80">
                    {labels.formResponses}
                  </h4>
                  {submission.responses.map((r) => (
                    <div
                      key={r.fieldKey}
                      className="rounded-lg border border-brand-border bg-brand-hover/80 px-3 py-2"
                    >
                      <p className="text-xs font-semibold text-brand-ink/65 dark:text-brand-accent">
                        {r.label}
                      </p>
                      <p className="text-sm text-foreground">
                        {r.redacted
                          ? labels.redacted
                          : formatDisplayValue(r.displayValue)}
                      </p>
                    </div>
                  ))}
                </section>

                <section
                  className={`h-fit space-y-3 rounded-xl border p-4 ${SENTIMENT_PANEL[submission.sentiment]}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-sm font-semibold">
                      {labels.aiAnalysis}
                    </h4>
                    <span className="rounded-full bg-clm-surface/70 px-2 py-0.5 text-xs">
                      {labels.advisory}
                    </span>
                  </div>
                  <SentimentBadge sentiment={submission.sentiment} />
                  <div>
                    <p className="text-xs font-semibold">
                      {labels.confidence}:{' '}
                      {Math.round(submission.confidence * 100)}%
                    </p>
                    <div className="mt-1 h-2 overflow-hidden rounded-full bg-clm-surface/80">
                      <div
                        className={`h-full rounded-full ${SENTIMENT_BAR[submission.sentiment]}`}
                        style={{ width: `${submission.confidence * 100}%` }}
                      />
                    </div>
                  </div>
                  <p className="text-xs font-medium">
                    {labels.category}: {submission.category}
                  </p>
                  <p className="text-sm">{submission.detail.rationale}</p>
                  {submission.detail.keyPhrases.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {submission.detail.keyPhrases.map((p) => (
                        <span
                          key={p}
                          className="rounded-full border border-current/10 bg-clm-surface/80 px-2 py-1 text-xs font-medium"
                        >
                          {p}
                        </span>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            </Modal.Body>
            <Modal.Footer>
              <Button variant="primary" onPress={onClose}>
                {labels.close}
              </Button>
            </Modal.Footer>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal>
  );
}
