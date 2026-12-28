import type { ReactNode } from 'react';
import { ClockIcon } from '@heroicons/react/24/outline';
import { Badge } from '../features/form-builder/ui/badge.js';
import { cn } from '../features/form-builder/lib/utils.js';
import { workflowStatusTone } from '../features/contract-management/lib/contract-status.js';

export type HistoryTimelineMeta = { label: string; value: string };

export type HistoryTimelineItem = {
  id: string;
  type: string;
  label: string;
  at: string;
  atDisplay: string;
  meta?: HistoryTimelineMeta[];
  comments?: string | null;
  /** When set, show as secondary title next to the status badge (RFP pattern). */
  titleBesideBadge?: string;
};

function capitalizeWords(value: string): string {
  return value
    .trim()
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

/** Shared empty / loading / error blocks for history drawers. */
export function HistoryTimelineEmpty({
  message,
}: {
  message: string;
}): ReactNode {
  return (
    <div className="flex min-h-40 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-brand-border bg-clm-surface px-4 text-center">
      <ClockIcon className="h-8 w-8 text-brand-ink/35" aria-hidden />
      <p className="text-sm text-brand-muted">{message}</p>
    </div>
  );
}

/**
 * Uniform history timeline for contract / RFP / evaluation drawers.
 * Status chips use workflow tones (light + dark).
 */
export function HistoryTimeline({
  items,
}: {
  items: HistoryTimelineItem[];
}): ReactNode {
  if (items.length === 0) return null;

  return (
    <ol className="relative ms-1.5 space-y-0 border-s-2 border-brand-border sm:ms-2">
      {items.map((item, index) => {
        const isLast = index === items.length - 1;
        const tone = workflowStatusTone(item.type || item.label);
        const badgeLabel = capitalizeWords(item.label || item.type);
        const meta = item.meta ?? [];

        return (
          <li
            key={`${item.id}-${item.at}-${index}`}
            className="relative ps-4 sm:ps-5"
          >
            <span
              className={cn(
                'absolute -start-[7px] top-3 z-10 h-3.5 w-3.5 rounded-full border-2 border-clm-surface shadow-sm',
                tone.dot,
              )}
              aria-hidden
            />
            <article
              className={cn(
                'mb-3 rounded-xl border border-brand-border bg-clm-surface px-3 py-2.5 shadow-sm sm:mb-4 sm:px-4 sm:py-3',
                'transition-shadow duration-200 hover:shadow-md',
                isLast && 'mb-0',
              )}
            >
              <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  {item.titleBesideBadge ? (
                    <p className="text-sm font-semibold text-foreground">
                      {item.titleBesideBadge}
                    </p>
                  ) : null}
                  <Badge
                    variant="tone"
                    className={cn(
                      'max-w-full whitespace-normal rounded-full px-2.5 py-1 text-[10px] font-semibold capitalize leading-snug',
                      tone.badge,
                    )}
                  >
                    {badgeLabel}
                  </Badge>
                </div>
                <time
                  className="shrink-0 text-[11px] font-medium text-brand-muted"
                  dateTime={item.at}
                >
                  {item.atDisplay}
                </time>
              </div>
              {meta.length > 0 ? (
                <dl className="mt-2 space-y-1 border-t border-brand-border pt-2">
                  {meta.map((row) => (
                    <div
                      key={row.label}
                      className="flex items-baseline justify-between gap-2 text-xs"
                    >
                      <dt className="shrink-0 font-medium capitalize text-brand-muted">
                        {capitalizeWords(row.label)}:
                      </dt>
                      <dd className="min-w-0 text-end font-semibold capitalize text-foreground">
                        {row.value}
                      </dd>
                    </div>
                  ))}
                </dl>
              ) : null}
              {item.comments?.trim() ? (
                <p className="mt-2 rounded-lg bg-brand-hover px-2.5 py-1.5 text-xs leading-relaxed text-brand-ink/80">
                  {item.comments.trim()}
                </p>
              ) : null}
            </article>
          </li>
        );
      })}
    </ol>
  );
}
