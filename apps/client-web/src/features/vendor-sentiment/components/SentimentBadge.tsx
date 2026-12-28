import { useTranslation } from '@clm/language';
import { cn } from '../../form-builder/lib/utils.js';
import type { SentimentLabel } from '../api/types.js';
import { SENTIMENT_BADGE } from '../lib/sentiment-tones.js';

const LABEL_KEYS: Record<SentimentLabel, string> = {
  positive: 'vendorFeedback:pulse.positive',
  neutral: 'vendorFeedback:pulse.neutral',
  negative: 'vendorFeedback:pulse.negative',
  needs_review: 'vendorFeedback:pulse.needsReview',
};

export function SentimentBadge({
  sentiment,
  className,
}: {
  sentiment: SentimentLabel;
  className?: string;
}) {
  const { t } = useTranslation();
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold',
        SENTIMENT_BADGE[sentiment],
        className,
      )}
    >
      <span
        className="h-1.5 w-1.5 rounded-full bg-current opacity-70"
        aria-hidden
      />
      {t(LABEL_KEYS[sentiment])}
    </span>
  );
}

export function StarRating({ rating }: { rating: number | null }) {
  if (rating === null) return <span className="text-brand-ink/45">—</span>;
  return (
    <span
      className="whitespace-nowrap text-amber-500"
      aria-label={`${rating} of 5 stars`}
    >
      {'★'.repeat(rating)}
      <span className="text-brand-border dark:text-brand-ink/25">
        {'★'.repeat(5 - rating)}
      </span>
    </span>
  );
}
