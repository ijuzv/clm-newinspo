import { useEffect, useMemo, useState } from 'react';
import { Button, Card } from '@heroui/react';
import type { SubmissionAnalysis } from '../api/types.js';
import { SentimentBadge, StarRating } from './SentimentBadge.js';

const PAGE_SIZE = 10;

type FeedbackTableProps = {
  submissions: SubmissionAnalysis[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  labels: {
    contract: string;
    vendor: string;
    submittedBy: string;
    rating: string;
    sentiment: string;
    confidence: string;
    loadMore: string;
  };
};

export function FeedbackTable({
  submissions,
  selectedId,
  onSelect,
  labels,
}: FeedbackTableProps) {
  const submissionKey = useMemo(
    () => submissions.map((s) => s.submissionId).join('|'),
    [submissions],
  );
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [submissionKey]);

  const visibleRows = submissions.slice(0, visibleCount);
  const hasMore = visibleCount < submissions.length;

  return (
    <div className="space-y-3">
      <Card className="overflow-hidden border border-brand-border bg-clm-surface shadow-sm">
        <div className="clm-scroll-table w-full max-h-full scrollbar-none">
          <table className="min-w-[40rem] text-left text-sm">
            <thead className="border-b border-brand-border text-xs uppercase text-brand-ink/55">
              <tr>
                <th className="w-[28%] px-3 py-3">{labels.contract}</th>
                <th className="w-[16%] px-3 py-3">{labels.vendor}</th>
                <th className="w-[20%] px-3 py-3">{labels.submittedBy}</th>
                <th className="w-[14%] px-3 py-3">{labels.rating}</th>
                <th className="w-[12%] px-3 py-3">{labels.sentiment}</th>
                <th className="w-[10%] px-3 py-3">{labels.confidence}</th>
              </tr>
            </thead>
            <tbody>
              {visibleRows.map((row) => (
                <tr
                  key={row.submissionId}
                  onClick={() => onSelect(row.submissionId)}
                  className={`cursor-pointer border-b border-brand-border/60 transition hover:bg-brand-hover ${
                    selectedId === row.submissionId
                      ? 'bg-[#EEF2FF]/70 dark:bg-brand/15'
                      : ''
                  }`}
                >
                  <td
                    className="truncate px-3 py-3 font-medium"
                    title={row.contractReference}
                  >
                    {row.contractReference}
                  </td>
                  <td className="truncate px-3 py-3" title={row.vendorName}>
                    {row.vendorName}
                  </td>
                  <td className="px-3 py-3">
                    <div>
                      <p className="font-medium">{row.submitter.displayName}</p>
                      {row.submitter.jobTitle &&
                        row.submitter.jobTitle !== '—' && (
                          <p className="truncate text-xs text-brand-muted">
                            {row.submitter.jobTitle}
                          </p>
                        )}
                    </div>
                  </td>
                  <td className="whitespace-nowrap px-3 py-3">
                    <StarRating rating={row.starRating} />
                  </td>
                  <td className="px-3 py-3">
                    <SentimentBadge sentiment={row.sentiment} />
                  </td>
                  <td className="px-3 py-3 tabular-nums">
                    {Math.round(row.confidence * 100)}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      {hasMore && (
        <div className="flex justify-center">
          <Button
            size="sm"
            variant="secondary"
            className="rounded-full border-0 bg-brand-hover px-4 text-brand-ink hover:bg-brand-hover"
            onPress={() => setVisibleCount((count) => count + PAGE_SIZE)}
          >
            {labels.loadMore}
          </Button>
        </div>
      )}
    </div>
  );
}
