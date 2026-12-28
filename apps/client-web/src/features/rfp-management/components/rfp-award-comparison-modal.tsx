import { useEffect, useState } from 'react';
import { useTranslation } from '@clm/language';
import {
  ChatBubbleLeftEllipsisIcon,
  InformationCircleIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import { StarIcon } from '@heroicons/react/24/solid';
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '../../form-builder/ui/alert-dialog.js';
import { Button } from '../../form-builder/ui/button.js';
import { cn } from '../../form-builder/lib/utils.js';
import { formatMoney } from '../../proposals/lib/format.js';
import type {
  EvaluationComparisonEval,
  EvaluationComparisonProposal,
  EvaluationComparisonResult,
} from '../api/rfp-form-api.js';
import {
  CONSENSUS_STAR_COUNT,
  consensusStarFill,
} from '../lib/consensus-star-fill.js';

function evalGlyph(status: string): { char: string; cls: string } {
  const key = status.toLowerCase();
  if (key === 'recommend' || key === 'recommended' || key === 'approved')
    return { char: '✓', cls: 'text-emerald-600' };
  if (key === 'recommend_with_conditions')
    return { char: '△', cls: 'text-amber-700' };
  if (
    key === 'do_not_recommend' ||
    key === 'not_recommended' ||
    key === 'rejected'
  )
    return { char: '✕', cls: 'text-red-500' };
  if (key === 'pending') return { char: '●', cls: 'text-violet-600' };
  if (key === 'skipped') return { char: '○', cls: 'text-brand-ink/45' };
  return { char: '○', cls: 'text-brand-ink/45' };
}

function cardSelectionClass(
  proposalId: string,
  selectedProposalId: string | null,
): string {
  if (!selectedProposalId) {
    return 'border-brand-border bg-clm-surface hover:bg-brand-hover';
  }
  return proposalId === selectedProposalId
    ? 'border-emerald-200 bg-emerald-50'
    : 'border-brand-border bg-brand-hover opacity-60';
}

function ConsensusStars({
  fill,
  label,
}: {
  fill: number;
  label: string;
}) {
  return (
    <div
      className="inline-flex shrink-0 items-center gap-0.5"
      role="img"
      aria-label={label}
    >
      {Array.from({ length: CONSENSUS_STAR_COUNT }, (_, i) => {
        const portion = Math.min(1, Math.max(0, fill - i));
        return (
          <span key={i} className="relative inline-block h-3.5 w-3.5">
            <StarIcon className="absolute inset-0 h-3.5 w-3.5 text-brand-ink" />
            {portion > 0 ? (
              <span
                className="absolute inset-0 overflow-hidden"
                style={{ width: `${portion * 100}%` }}
              >
                <StarIcon className="h-3.5 w-3.5 text-emerald-500" />
              </span>
            ) : null}
          </span>
        );
      })}
    </div>
  );
}

function EvaluatorRow({ ev }: { ev: EvaluationComparisonEval }) {
  const { t } = useTranslation();
  const [commentsOpen, setCommentsOpen] = useState(false);
  const glyph = evalGlyph(ev.cellStatus);
  const note = ev.comments?.trim();
  const scoreLabel =
    ev.score != null
      ? t('rfp:sim.award.evalScoreOf', {
          defaultValue: '{{score}}/100',
          score: ev.score,
        })
      : null;

  return (
    <li className="space-y-0.5">
      <div className="flex items-center gap-1.5 text-xs text-foreground">
        <span className={cn('shrink-0', glyph.cls)}>{glyph.char}</span>
        <span
          className="min-w-0 flex-1 truncate"
          title={
            [ev.evaluatorLabel, scoreLabel].filter(Boolean).join(' · ') ||
            undefined
          }
        >
          {ev.evaluatorLabel}
          {scoreLabel ? (
            <span className="text-brand-ink/70">{` · ${scoreLabel}`}</span>
          ) : null}
        </span>
        <button
          type="button"
          className={cn(
            'inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-brand-muted hover:bg-brand-hover hover:text-foreground',
            commentsOpen && 'bg-sky-100 text-sky-800',
            !note && 'opacity-40',
          )}
          aria-expanded={commentsOpen}
          aria-label={t('rfp:sim.award.viewComments', {
            defaultValue: 'View comments',
          })}
          onClick={(e) => {
            e.stopPropagation();
            setCommentsOpen((open) => !open);
          }}
        >
          <ChatBubbleLeftEllipsisIcon className="h-4 w-4" />
        </button>
      </div>
      {ev.evaluatorName ? (
        <p
          className="truncate pl-5 text-[11px] text-brand-muted"
          title={ev.evaluatorName}
        >
          {ev.evaluatorName}
        </p>
      ) : null}
      {commentsOpen ? (
        <p className="ml-5 rounded-md border border-brand-border bg-brand-hover px-2 py-1.5 text-xs leading-snug text-brand-ink/80">
          {note ||
            t('rfp:sim.award.noComments', { defaultValue: 'No comments' })}
        </p>
      ) : null}
    </li>
  );
}

function ProposalCard({
  proposal,
  selectedProposalId,
  onSelect,
}: {
  proposal: EvaluationComparisonProposal;
  selectedProposalId: string | null;
  onSelect: (proposalId: string) => void;
}) {
  const { t } = useTranslation();
  const amount =
    proposal.proposalAmount != null && proposal.currency
      ? formatMoney(Number(proposal.proposalAmount), proposal.currency)
      : proposal.proposalAmount ?? null;
  const starFill = consensusStarFill(proposal.evaluations);
  const starLabel = t('rfp:sim.award.consensusStars', {
    defaultValue: 'Recommendation consensus {{fill}} of {{max}} stars',
    fill: Number(starFill.toFixed(1)),
    max: CONSENSUS_STAR_COUNT,
  });

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onSelect(proposal.proposalId)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(proposal.proposalId);
        }
      }}
      className={cn(
        'min-w-0 w-full cursor-pointer rounded-lg border p-3 space-y-2 text-left transition-colors',
        cardSelectionClass(proposal.proposalId, selectedProposalId),
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span
          className="min-w-0 flex-1 truncate text-sm font-semibold text-foreground"
          title={proposal.vendorName ?? undefined}
        >
          {proposal.vendorName ?? '—'}
        </span>
        <ConsensusStars fill={starFill} label={starLabel} />
      </div>

      <ul className="space-y-1.5">
        {proposal.evaluations.map((ev) => (
          <EvaluatorRow key={ev.evaluationId} ev={ev} />
        ))}
      </ul>

      {amount != null || proposal.score != null ? (
        <div className="space-y-0.5 border-t border-brand-border pt-2 text-xs">
          {amount != null ? (
            <div className="flex items-baseline justify-between gap-2">
              <span className="min-w-0 truncate text-brand-muted">
                {t('rfp:sim.award.proposalAmount', {
                  defaultValue: 'Proposal Amount',
                })}
              </span>
              <span className="shrink-0 font-medium text-foreground tabular-nums">
                {amount}
              </span>
            </div>
          ) : null}
          {proposal.score != null ? (
            <div className="flex items-baseline justify-between gap-2">
              <span className="min-w-0 truncate text-brand-muted">
                {t('rfp:sim.award.overallScore', {
                  defaultValue: 'Overall Score',
                })}
              </span>
              <span className="shrink-0 font-medium text-foreground tabular-nums">
                {t('rfp:sim.award.overallScoreOf', {
                  defaultValue: '{{score}} / 100',
                  score: proposal.score,
                })}
              </span>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function ComparisonHelp({ onDismiss }: { onDismiss: () => void }) {
  const { t } = useTranslation();
  return (
    <div
      className="flex items-start gap-2 rounded-lg border border-sky-200 border-l-4 border-l-sky-400 bg-sky-50 px-3 py-2 text-sm leading-snug text-sky-950"
      role="status"
    >
      <InformationCircleIcon className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" />
      <p className="min-w-0 flex-1">
        {t('rfp:sim.award.comparisonHelp', {
          defaultValue:
            'Click a vendor card to choose one winner. The selected vendor is highlighted in light green and the others are grayed out. Review evaluator comments, then click Select.',
        })}
      </p>
      <button
        type="button"
        className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-sky-800 hover:bg-sky-100"
        aria-label={t('common:close', { defaultValue: 'Close' })}
        onClick={onDismiss}
      >
        <XMarkIcon className="h-4 w-4" />
      </button>
    </div>
  );
}

export function RfpAwardComparisonModal({
  open,
  onClose,
  data,
  isLoading,
  onSelectProposal,
}: {
  open: boolean;
  onClose: () => void;
  data: EvaluationComparisonResult | undefined;
  isLoading: boolean;
  onSelectProposal?: (proposalId: string) => void;
}) {
  const { t } = useTranslation();
  const [selectedProposalId, setSelectedProposalId] = useState<string | null>(
    null,
  );
  const [helpOpen, setHelpOpen] = useState(true);

  useEffect(() => {
    if (!open) {
      setSelectedProposalId(null);
      setHelpOpen(true);
    }
  }, [open]);

  const count = data?.proposals.length ?? 0;
  const dialogWidth =
    isLoading || count >= 3
      ? 'max-w-4xl'
      : count === 2
        ? 'max-w-2xl'
        : 'max-w-md';
  const gridCols =
    count <= 1
      ? 'grid-cols-1'
      : count === 2
        ? 'grid-cols-1 sm:grid-cols-2'
        : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3';

  return (
    <AlertDialog
      open={open}
      onOpenChange={onClose}
      dialogClassName={cn(
        'flex max-h-[85vh] w-full flex-col overflow-hidden',
        dialogWidth,
      )}
    >
      <AlertDialogContent className="min-h-0 flex-1 overflow-hidden">
        <AlertDialogHeader className="shrink-0">
          <AlertDialogTitle>
            {t('rfp:sim.award.comparisonTitle', {
              defaultValue: 'Approval summary',
            })}
          </AlertDialogTitle>
          {helpOpen ? (
            <ComparisonHelp onDismiss={() => setHelpOpen(false)} />
          ) : null}
        </AlertDialogHeader>

        <div className="min-h-0 flex-1 overflow-y-auto [scrollbar-width:thin]">
          {isLoading ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 3 }).map((_, i) => (
                <div
                  key={i}
                  className="h-32 animate-pulse rounded-lg bg-brand-hover"
                />
              ))}
            </div>
          ) : !data?.proposals.length ? (
            <p className="text-sm text-brand-muted">
              {t('rfp:sim.award.noProposals', {
                defaultValue: 'No proposals available.',
              })}
            </p>
          ) : (
            <div className={cn('grid gap-3', gridCols)}>
              {data.proposals.map((p) => (
                <ProposalCard
                  key={p.proposalId}
                  proposal={p}
                  selectedProposalId={selectedProposalId}
                  onSelect={setSelectedProposalId}
                />
              ))}
            </div>
          )}
        </div>

        <AlertDialogFooter className="shrink-0 justify-between border-t border-brand-border pt-3 sm:justify-between">
          <div>
            {selectedProposalId ? (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="cursor-pointer"
                onClick={() => setSelectedProposalId(null)}
              >
                {t('rfp:sim.actions.deselect', { defaultValue: 'Deselect' })}
              </Button>
            ) : null}
          </div>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={onClose}
            >
              {t('common:close', { defaultValue: 'Close' })}
            </Button>
            {selectedProposalId ? (
              <Button
                type="button"
                size="sm"
                className="cursor-pointer"
                onClick={() => {
                  onSelectProposal?.(selectedProposalId);
                  onClose();
                }}
              >
                {t('rfp:sim.actions.select', { defaultValue: 'Select' })}
              </Button>
            ) : null}
          </div>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
