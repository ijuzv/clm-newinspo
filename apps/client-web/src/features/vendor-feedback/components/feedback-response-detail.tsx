import type { ReactNode } from 'react';
import { useTranslation } from '@clm/language';
import { SentimentBadge } from '../../vendor-sentiment/components/SentimentBadge.js';
import { StarRating } from '../../vendor-sentiment/components/SentimentBadge.js';
import type {
  FeedbackAnalysis,
  FeedbackFormValues,
} from '../lib/analyze-feedback.js';
import type { VendorFeedbackEntry } from '../lib/types.js';

function FormField({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="rounded-lg border border-sky-100 bg-sky-50/60 px-3 py-2 dark:border-sky-900/40 dark:bg-sky-950/25">
      <p className="text-xs font-semibold text-sky-700 dark:text-sky-300">{label}</p>
      <div className="mt-0.5 text-sm text-foreground">{value}</div>
    </div>
  );
}

type ResponseProps = {
  values: FeedbackFormValues;
  className?: string;
};

export function FeedbackFormResponsesSection({
  values,
  className,
}: ResponseProps) {
  const { t } = useTranslation();
  return (
    <section className={className}>
      <h4 className="mb-3 text-sm font-semibold text-brand-ink/80">
        {t('vendorSentiment:drawer.formResponses')}
      </h4>
      <div className="space-y-3">
        <FormField
          label={t('vendorFeedback:fields.overallSatisfaction')}
          value={<StarRating rating={values.overallSatisfaction} />}
        />
        <FormField
          label={t('vendorFeedback:fields.vendorResponsiveness')}
          value={values.vendorResponsiveness}
        />
        <FormField
          label={t('vendorFeedback:fields.areasOfConcern')}
          value={values.areasOfConcern.trim() || '—'}
        />
        <FormField
          label={t('vendorFeedback:fields.comment')}
          value={
            <span className="whitespace-pre-wrap">
              {values.comment.trim() || '—'}
            </span>
          }
        />
      </div>
    </section>
  );
}

export function FeedbackAiAnalysisSection({
  analysis,
  className,
}: {
  analysis: FeedbackAnalysis;
  className?: string;
}) {
  const { t } = useTranslation();
  const analysisStyle =
    analysis.sentiment === 'negative'
      ? 'border-rose-200 bg-rose-50 text-rose-950 dark:border-rose-800 dark:bg-rose-950/35 dark:text-rose-200'
      : analysis.sentiment === 'positive'
        ? 'border-emerald-200 bg-emerald-50 text-emerald-950 dark:border-emerald-800 dark:bg-emerald-950/35 dark:text-emerald-200'
        : analysis.sentiment === 'needs_review'
          ? 'border-amber-200 bg-amber-50 text-amber-950 dark:border-amber-800 dark:bg-amber-950/35 dark:text-amber-200'
          : 'border-brand-border bg-brand-hover text-foreground dark:border-brand-border dark:bg-brand-hover';
  const confidenceColor =
    analysis.sentiment === 'negative'
      ? 'bg-rose-600'
      : analysis.sentiment === 'positive'
        ? 'bg-emerald-600'
        : analysis.sentiment === 'needs_review'
          ? 'bg-amber-500'
          : 'bg-slate-500';

  return (
    <section
      className={`h-fit space-y-3 rounded-xl border p-4 ${analysisStyle} ${className ?? ''}`}
    >
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-sm font-semibold">
          {t('vendorSentiment:drawer.aiAnalysis')}
        </h4>
        <span className="rounded-full bg-clm-surface/70 px-2 py-0.5 text-xs">
          {t('vendorSentiment:drawer.advisory')}
        </span>
      </div>
      <SentimentBadge sentiment={analysis.sentiment} />
      <div>
        <p className="text-xs font-semibold">
          {t('vendorSentiment:drawer.confidence')}:{' '}
          {Math.round(analysis.confidence * 100)}%
        </p>
        <div className="mt-1 h-2 overflow-hidden rounded-full bg-clm-surface/80">
          <div
            className={`h-full rounded-full ${confidenceColor}`}
            style={{ width: `${analysis.confidence * 100}%` }}
          />
        </div>
      </div>
      <p className="text-xs font-medium">
        {t('vendorSentiment:drawer.category')}: {analysis.category}
      </p>
      <p className="text-sm">{analysis.rationale}</p>
      {analysis.keyPhrases.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {analysis.keyPhrases.map((p) => (
            <span
              key={p}
              className="rounded-full border border-current/10 bg-clm-surface/80 px-2 py-1 text-xs font-medium"
            >
              {p}
            </span>
          ))}
        </div>
      ) : null}
    </section>
  );
}

export function feedbackEntryToFormValues(
  entry: VendorFeedbackEntry,
): FeedbackFormValues {
  return {
    overallSatisfaction: entry.overallSatisfaction,
    vendorResponsiveness: entry.vendorResponsiveness,
    areasOfConcern: entry.areasOfConcern,
    comment: entry.comment,
  };
}

export function feedbackEntryToAnalysis(
  entry: VendorFeedbackEntry,
): FeedbackAnalysis {
  return {
    sentiment: entry.sentiment,
    confidence: entry.confidence,
    category: entry.category,
    rationale: entry.rationale,
    keyPhrases: entry.keyPhrases,
  };
}
