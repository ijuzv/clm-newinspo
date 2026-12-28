import { useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from '@clm/language';
import { ChatBubbleLeftEllipsisIcon } from '@heroicons/react/24/outline';
import { Button } from '../../form-builder/ui/button.js';
import { Card } from '../../form-builder/ui/card.js';
import { cn } from '../../form-builder/lib/utils.js';
import { formatMoney } from '../../proposals/lib/format.js';
import { isProposalViewHidden } from '../lib/invitation-status-date.js';
import type {
  EvaluationComparisonEval,
  EvaluationComparisonProposal,
} from '../api/rfp-form-api.js';
import type { ProposalDrawerMode } from './rfp-proposals-table.js';
import { VendorIdentityCell } from './vendor-identity-cell.js';

/** Sticky approver rail — muted band + edge divider (matches reference). */
const STICKY_COL =
  'min-w-[9rem] w-[9rem] max-w-[9rem] sm:min-w-[11rem] sm:w-[11rem] sm:max-w-[11rem] lg:min-w-[12rem] lg:w-[12rem] lg:max-w-[12rem]';
const STICKY_EDGE =
  'sticky left-0 border-e border-brand-border bg-brand-hover';
const STICKY = cn(
  STICKY_EDGE,
  'z-10 border-b border-brand-border group-hover:bg-brand-border/60 dark:group-hover:bg-white/[0.06]',
  STICKY_COL,
);
const STICKY_HEAD = cn(
  STICKY_EDGE,
  'z-20 border-b border-brand-border',
  STICKY_COL,
);

/** Vendor columns fill leftover space; min-width keeps scroll when many vendors. */
const VENDOR_COL = 'min-w-[14.5rem]';
const CELL_PAD = 'px-3 py-3 sm:px-4 sm:py-3.5';

type ComparisonLevel = {
  levelOrder: number;
  evaluatorLabel: string;
  evaluatorName: string | null;
};

function comparisonLevels(
  proposals: EvaluationComparisonProposal[],
): ComparisonLevel[] {
  const map = new Map<number, { label: string; name: string | null }>();
  for (const p of proposals) {
    for (const ev of p.evaluations) {
      const existing = map.get(ev.levelOrder);
      if (!existing) {
        map.set(ev.levelOrder, {
          label: ev.evaluatorLabel,
          name: ev.evaluatorName,
        });
      } else if (!existing.name && ev.evaluatorName) {
        existing.name = ev.evaluatorName;
      }
    }
  }
  return [...map.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([levelOrder, { label, name }]) => ({
      levelOrder,
      evaluatorLabel: label,
      evaluatorName: name,
    }));
}

function evalForLevel(
  proposal: EvaluationComparisonProposal,
  levelOrder: number,
): EvaluationComparisonEval | undefined {
  return proposal.evaluations.find((e) => e.levelOrder === levelOrder);
}

function cellTone(status: string): string {
  const key = status.toLowerCase();
  if (key === 'recommend')
    return 'text-emerald-600 dark:text-emerald-400';
  if (key === 'recommend_with_conditions')
    return 'text-amber-700 dark:text-amber-300';
  if (key === 'do_not_recommend') return 'text-red-600 dark:text-red-400';
  if (key === 'pending') return 'text-sky-700 dark:text-sky-300';
  return 'text-brand-muted';
}

function finalStatusClass(status: string): string {
  const key = status.toLowerCase();
  if (key === 'recommended') return 'text-emerald-600 dark:text-emerald-400';
  if (key === 'not_recommended' || key === 'do_not_recommend')
    return 'text-red-600 dark:text-red-400';
  if (key === 'recommended_with_conditions')
    return 'text-amber-700 dark:text-amber-300';
  if (key === 'pending') return 'text-sky-700 dark:text-sky-300';
  return 'text-brand-ink';
}

function CommentsBubble({ comments }: { comments: string | null }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const note = comments?.trim();
  const preview =
    note || t('rfp:sim.award.noComments', { defaultValue: 'No comments' });

  return (
    <span className="relative inline-flex shrink-0">
      <button
        type="button"
        className={cn(
          'inline-flex h-5 w-5 items-center justify-center rounded-md text-brand-ink/45 transition-colors hover:bg-brand-hover hover:text-brand-ink dark:hover:bg-white/10',
          open &&
            'bg-sky-100 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300',
          !note && 'opacity-40',
        )}
        title={preview}
        aria-expanded={open}
        aria-label={t('rfp:sim.award.viewComments', {
          defaultValue: 'View comments',
        })}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
      >
        <ChatBubbleLeftEllipsisIcon className="h-3.5 w-3.5" />
      </button>
      {open ? (
        <span className="absolute start-0 top-full z-30 mt-1.5 w-52 max-w-[70vw] whitespace-normal rounded-lg border border-brand-border bg-clm-surface dark:bg-clm-surface px-2.5 py-2 text-xs leading-snug text-brand-ink/80 shadow-md">
          {preview}
        </span>
      ) : null}
    </span>
  );
}

function CellStatus({ ev }: { ev: EvaluationComparisonEval | undefined }) {
  const { t } = useTranslation();
  if (!ev) {
    return <span className="text-brand-ink/45">—</span>;
  }
  const key = ev.cellStatus.toLowerCase();
  const glyph =
    key === 'recommend'
      ? '✓'
      : key === 'do_not_recommend'
        ? '✕'
        : key === 'recommend_with_conditions'
          ? '△'
          : key === 'pending'
            ? '●'
            : '○';
  const label = t(`rfp:sim.comparison.cell.${key}`, {
    defaultValue:
      key === 'recommend'
        ? 'Rec.'
        : key === 'do_not_recommend'
          ? 'Not rec.'
          : key === 'recommend_with_conditions'
            ? 'Conditions'
            : key === 'pending'
              ? 'Pending'
              : key === 'skipped'
                ? 'Skipped'
                : 'Waiting',
  });
  return (
    <div className="inline-flex flex-nowrap items-center gap-1.5 whitespace-nowrap">
      <span
        className={cn(
          'inline-flex items-center gap-1 text-sm font-medium',
          cellTone(key),
        )}
      >
        <span aria-hidden className="text-[0.95em] leading-none">
          {glyph}
        </span>
        {label}
      </span>
      <CommentsBubble comments={ev.comments} />
    </div>
  );
}

function FinalStatusCell({ status }: { status: string }) {
  const { t } = useTranslation();
  const key = status.toLowerCase();
  const label = t(`rfp:sim.comparison.final.${key}`, {
    defaultValue: status.replace(/_/g, ' '),
  });
  return (
    <span
      className={cn(
        'whitespace-nowrap text-sm font-semibold capitalize',
        finalStatusClass(status),
      )}
    >
      {label}
    </span>
  );
}

function StickyLabel({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <td
      className={cn(
        CELL_PAD,
        'box-border align-middle font-semibold text-brand-ink whitespace-nowrap',
        STICKY,
        className,
      )}
    >
      {children}
    </td>
  );
}

function VendorTd({
  children,
  className,
  highlight,
}: {
  children: ReactNode;
  className?: string;
  highlight?: 'score' | 'value' | null;
}) {
  return (
    <td
      className={cn(
        CELL_PAD,
        'align-middle whitespace-nowrap text-center text-brand-ink',
        'border-b border-e border-brand-border last:border-e-0',
        VENDOR_COL,
        highlight === 'score' &&
          'bg-emerald-50 dark:bg-emerald-500/15',
        highlight === 'value' && 'bg-sky-50 dark:bg-sky-500/15',
        className,
      )}
    >
      {children}
    </td>
  );
}

function ComparisonRow({ children }: { children: ReactNode }) {
  return (
    <tr className="group hover:bg-brand-hover/40 [&:last-child>td]:border-b-0">
      {children}
    </tr>
  );
}

export function RfpEvaluationComparisonTable({
  proposals,
  isLoading,
  isEvaluationCriteriaEnabled = false,
  onOpenProposal,
}: {
  proposals: EvaluationComparisonProposal[] | undefined;
  isLoading?: boolean;
  isEvaluationCriteriaEnabled?: boolean;
  onOpenProposal: (proposalId: string, mode: ProposalDrawerMode) => void;
}) {
  const { t } = useTranslation();
  const rows = proposals ?? [];
  const levels = useMemo(() => comparisonLevels(rows), [rows]);

  const bestScoreId = useMemo(() => {
    if (!isEvaluationCriteriaEnabled) return null;
    let best: { id: string; score: number } | null = null;
    for (const p of rows) {
      if (p.score == null) continue;
      if (!best || p.score > best.score)
        best = { id: p.proposalId, score: p.score };
    }
    return best?.id ?? null;
  }, [rows, isEvaluationCriteriaEnabled]);

  const lowestValueId = useMemo(() => {
    let lowest: { id: string; amount: number } | null = null;
    for (const p of rows) {
      if (p.proposalAmount == null) continue;
      const amount = Number(p.proposalAmount);
      if (!Number.isFinite(amount)) continue;
      if (!lowest || amount < lowest.amount)
        lowest = { id: p.proposalId, amount };
    }
    return lowest?.id ?? null;
  }, [rows]);

  if (isLoading) {
    return (
      <Card className="min-w-0 overflow-hidden border-brand-border shadow-md">
        <div className="space-y-2 p-4">
          <div className="h-5 w-40 animate-pulse rounded bg-brand-hover" />
          <div className="h-36 animate-pulse rounded-xl bg-brand-hover" />
        </div>
      </Card>
    );
  }

  if (!rows.length) return null;

  const showScrollHint = rows.length > 2;

  return (
    <Card className="min-w-0 overflow-hidden border-brand-border shadow-md">
      <div className="flex flex-wrap items-end justify-between gap-2 px-4 pt-3.5 pb-2">
        <div className="min-w-0">
          <h2 className="text-base font-semibold tracking-tight text-brand-ink">
            {t('rfp:sim.comparison.title', { defaultValue: 'Comparison' })}
          </h2>
          <p className="mt-0.5 text-xs text-brand-ink/55">
            {t('rfp:sim.comparison.subtitle', {
              defaultValue: 'By proposal workflow approvers.',
            })}
          </p>
        </div>
        {showScrollHint ? (
          <p className="pb-0.5 text-[11px] text-brand-ink/45">
            {t('rfp:sim.comparison.scrollHint', {
              defaultValue: 'Scroll horizontally for more vendors →',
            })}
          </p>
        ) : null}
      </div>

      <div className="min-w-0 px-3 pb-3 sm:px-4">
        <div className="clm-scroll-table min-w-0 max-h-full overscroll-x-contain rounded-xl border border-brand-border bg-clm-surface [scrollbar-width:thin]">
          <table className="w-max min-w-full border-separate border-spacing-0 text-start text-sm">
            <thead>
              <tr className="border-b border-brand-border bg-brand-hover">
                <th
                  className={cn(
                    CELL_PAD,
                    'box-border text-start text-[11px] font-semibold uppercase tracking-wide text-brand-ink/55 whitespace-nowrap',
                    STICKY_HEAD,
                  )}
                >
                  {t('rfp:sim.comparison.approver', {
                    defaultValue: 'Approver',
                  })}
                </th>
                {rows.map((p) => (
                  <th
                    key={p.proposalId}
                    className={cn(
                      CELL_PAD,
                      'border-b border-e border-brand-border bg-brand-hover text-center font-semibold normal-case text-brand-ink last:border-e-0',
                      VENDOR_COL,
                    )}
                  >
                    <VendorIdentityCell name={p.vendorName} compact centered />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {levels.map((level) => (
                <ComparisonRow key={level.levelOrder}>
                  <StickyLabel className="align-top">
                    <div className="max-w-full space-y-0.5 font-normal">
                      <p
                        className="truncate text-sm font-semibold text-brand-ink"
                        title={level.evaluatorLabel}
                      >
                        {level.evaluatorLabel}
                      </p>
                      {level.evaluatorName ? (
                        <p
                          className="truncate text-[11px] text-brand-ink/55"
                          title={level.evaluatorName}
                        >
                          {level.evaluatorName}
                        </p>
                      ) : null}
                    </div>
                  </StickyLabel>
                  {rows.map((p) => (
                    <VendorTd key={p.proposalId}>
                      <CellStatus ev={evalForLevel(p, level.levelOrder)} />
                    </VendorTd>
                  ))}
                </ComparisonRow>
              ))}

              <ComparisonRow>
                <StickyLabel>
                  {t('rfp:sim.comparison.finalStatus', {
                    defaultValue: 'Evaluator consensus',
                  })}
                </StickyLabel>
                {rows.map((p) => (
                  <VendorTd key={p.proposalId}>
                    <FinalStatusCell status={p.finalStatus} />
                  </VendorTd>
                ))}
              </ComparisonRow>

              <ComparisonRow>
                <StickyLabel>
                  {t('rfp:sim.comparison.value', { defaultValue: 'Value' })}
                </StickyLabel>
                {rows.map((p) => (
                  <VendorTd
                    key={p.proposalId}
                    className="text-sm font-semibold tabular-nums"
                    highlight={
                      p.proposalId === lowestValueId ? 'value' : null
                    }
                  >
                    {p.proposalAmount != null && p.currency
                      ? formatMoney(Number(p.proposalAmount), p.currency)
                      : (p.proposalAmount ?? '—')}
                  </VendorTd>
                ))}
              </ComparisonRow>

              {isEvaluationCriteriaEnabled ? (
                <ComparisonRow>
                  <StickyLabel>
                    {t('rfp:sim.evaluate.total', {
                      defaultValue: 'Total Score',
                    })}
                  </StickyLabel>
                  {rows.map((p) => (
                    <VendorTd
                      key={p.proposalId}
                      className="text-sm tabular-nums text-brand-ink"
                      highlight={p.proposalId === bestScoreId ? 'score' : null}
                    >
                      {p.score != null
                        ? t('rfp:sim.award.overallScoreOf', {
                            defaultValue: '{{score}} / 100',
                            score: p.score,
                          })
                        : '—'}
                    </VendorTd>
                  ))}
                </ComparisonRow>
              ) : null}

              <ComparisonRow>
                <StickyLabel>
                  {t('rfp:sim.fields.action', { defaultValue: 'Action' })}
                </StickyLabel>
                {rows.map((p) => {
                  const showView = !isProposalViewHidden(p.proposalStatus);
                  return (
                    <VendorTd key={p.proposalId}>
                      {showView ? (
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-8 cursor-pointer rounded-lg border-brand-border bg-clm-surface px-3 text-xs font-medium text-brand-ink shadow-sm hover:bg-brand-hover sm:text-sm"
                          onClick={() => onOpenProposal(p.proposalId, 'view')}
                        >
                          {t('rfp:sim.comparison.detail', {
                            defaultValue: 'Detail',
                          })}
                        </Button>
                      ) : (
                        <span className="text-brand-ink/45">—</span>
                      )}
                    </VendorTd>
                  );
                })}
              </ComparisonRow>
            </tbody>
          </table>
        </div>
      </div>
    </Card>
  );
}
