import { useTranslation } from '@clm/language';

import { SparklesIcon } from '@heroicons/react/24/outline';

import { SentimentBadge } from '../../vendor-sentiment/components/SentimentBadge.js';

import type { VendorFeedbackDashboard } from '../lib/types.js';

export function FeedbackSentimentPanel({
  dashboard,
}: {
  dashboard: VendorFeedbackDashboard;
}) {
  const { t } = useTranslation();

  const { pulse } = dashboard;

  const chips = [
    {
      key: 'positive' as const,

      count: pulse.positive,

      tone:
        'text-emerald-700 bg-emerald-50 border-emerald-200 dark:text-emerald-300 dark:bg-emerald-950/35 dark:border-emerald-800',
    },

    {
      key: 'neutral' as const,

      count: pulse.neutral,

      tone:
        'text-brand-ink/80 bg-brand-hover border-brand-border dark:text-brand-ink dark:bg-brand-hover dark:border-brand-border',
    },

    {
      key: 'negative' as const,

      count: pulse.negative,

      tone:
        'text-rose-700 bg-rose-50 border-rose-200 dark:text-rose-300 dark:bg-rose-950/35 dark:border-rose-800',
    },

    {
      key: 'needsReview' as const,

      count: pulse.needsReview,

      tone:
        'text-amber-800 bg-amber-50 border-amber-200 dark:text-amber-200 dark:bg-amber-950/35 dark:border-amber-800',
    },
  ];

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {chips.map(({ key, count, tone }) => (
          <div
            key={key}
            className={`rounded-md border px-2 py-1.5 text-center ${tone}`}
          >
            <p className="text-[0.625rem] font-medium uppercase tracking-wide opacity-80">
              {t(
                `vendorFeedback:pulse.${key === 'needsReview' ? 'needsReview' : key}`,
              )}
            </p>

            <p className="text-lg font-bold tabular-nums">{count}</p>
          </div>
        ))}
      </div>

      <div className="flex items-center justify-between rounded-md border border-teal-200 bg-teal-50/80 px-3 py-2 text-teal-900 dark:border-teal-800 dark:bg-teal-950/35 dark:text-teal-200">
        <span className="flex items-center gap-1.5 text-xs font-medium">
          <SparklesIcon className="h-3.5 w-3.5 text-violet-600" aria-hidden />

          {t('vendorFeedback:pulse.health')}
        </span>

        <span className="text-lg font-bold tabular-nums">
          {pulse.overallPositivePercent}%
        </span>
      </div>

      <ul className="max-h-36 space-y-2 overflow-y-auto clm-scroll-hidden">
        {dashboard.entries.slice(0, 5).map((e) => (
          <li
            key={e.id}
            className="rounded-md border border-brand-border bg-brand-hover/50 px-2.5 py-2 text-xs"
          >
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium text-foreground">
                {e.vendorName}
              </span>

              <SentimentBadge sentiment={e.sentiment} />
            </div>

            <p className="mt-1 line-clamp-2 text-brand-ink/70">{e.comment}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
