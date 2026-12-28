import { useMemo } from 'react';
import { useTranslation } from '@clm/language';
import { Button } from '../../form-builder/ui/button.js';
import { Card } from '../../form-builder/ui/card.js';
import { formatDate, formatMoney } from '../../proposals/lib/format.js';
import { formatEnum } from '../lib/format-field-value.js';
import { formatInvitationClarificationLabel } from '../lib/invitation-clarification-label.js';
import {
  isMyApprovalsProposalRow,
  isProposalViewHidden,
  notRespondedInvitationCount,
  proposalStatusDate,
} from '../lib/invitation-status-date.js';
import { ProposalStatusBadge } from './rfp-badges.js';
import { VendorIdentityCell } from './vendor-identity-cell.js';
import type {
  RfpDetailInvitation,
  RfpDetailProposal,
  RfpDetailVendorSummary,
} from '../api/rfp-form-api.js';
import { SimTable, SimTableRow, SimTd } from './rfp-sim-table.js';

export type ProposalDrawerMode = 'view' | 'evaluate';

function scoreTone(score: number | null | undefined): string {
  if (score == null || Number.isNaN(score)) return 'text-brand-ink/70';
  if (score >= 80) return 'text-emerald-700';
  if (score >= 50) return 'text-amber-700';
  return 'text-red-700';
}

function hasProposalClarifications(row: RfpDetailProposal): boolean {
  const unanswered = row.clarifications?.unanswered ?? 0;
  const answered = row.clarifications?.answered ?? 0;
  return unanswered > 0 || answered > 0;
}

/** Proposals table from GET /rfp/:id/detail `proposals` (under_evaluation). */
export function RfpProposalsTable({
  rfpId: _rfpId,
  proposals,
  invitations = [],
  summary,
  currency,
  showMyApprovalsActions = false,
  showEvaluatorColumns = false,
  showAiScore = false,
  viewOnly = false,
  compact = false,
  embedded = false,
  onOpenProposal,
  onSelectProposal,
}: {
  rfpId: string;
  proposals: RfpDetailProposal[];
  invitations?: RfpDetailInvitation[];
  summary?: RfpDetailVendorSummary;
  currency?: string | null;
  /** Evaluate / Select only when list tab is myApprovals. */
  showMyApprovalsActions?: boolean;
  /** Extra evaluator columns when under evaluation and not final approver. */
  showEvaluatorColumns?: boolean;
  /** AI scorecard totals when the RFP has evaluation criteria. */
  showAiScore?: boolean;
  /** Awarded RFPs: View only — hide Evaluate / Select. */
  viewOnly?: boolean;
  /** Side-by-side with contract card: tighter table, hide submitted date. */
  compact?: boolean;
  /** Render inside a shared proposals + contract card. */
  embedded?: boolean;
  canRespondClarification?: boolean;
  onOpenProposal: (proposalId: string, mode: ProposalDrawerMode) => void;
  onSelectProposal?: (proposal: RfpDetailProposal) => void;
}) {
  const { t } = useTranslation();
  console.log(
    '[ai-report] table',
    proposals.map((row) => ({
      id: row.id,
      aiScoreStatus: row.aiScoreStatus ?? null,
      aiScore: row.aiScore ?? null,
    })),
  );

  const invitationByVendor = useMemo(
    () => new Map(invitations.map((inv) => [inv.vendorId, inv] as const)),
    [invitations],
  );

  const visibleProposals = useMemo(
    () =>
      showMyApprovalsActions
        ? proposals.filter(isMyApprovalsProposalRow)
        : proposals,
    [proposals, showMyApprovalsActions],
  );

  if (!visibleProposals.length) return null;

  const showActionColumn = visibleProposals.some((row) => {
    const hideView = isProposalViewHidden(row.proposalStatus);
    return (
      (!hideView && (row.isView === true || viewOnly)) ||
      (showMyApprovalsActions &&
        !viewOnly &&
        (row.canEvaluate === true || row.canSelectProposal === true))
    );
  });

  const showRecommendation = showEvaluatorColumns &&
    visibleProposals.some((row) => Boolean(row.recommendation?.trim()));
  const showMyScore = showEvaluatorColumns &&
    visibleProposals.some((row) => row.myScore != null);
  const showProposalNumber = showEvaluatorColumns &&
    visibleProposals.some((row) => Boolean(row.proposalNumber?.trim()));
  const showClarifications = showEvaluatorColumns &&
    visibleProposals.some((row) => hasProposalClarifications(row));

  const headers = [
    t('rfp:sim.fields.vendor'),
    ...(showProposalNumber
      ? [t('rfp:sim.fields.proposalNumber', { defaultValue: 'Proposal #' })]
      : []),
    t('rfp:sim.fields.amount'),
    ...(!compact ? [t('rfp:sim.fields.submitted')] : []),
    t('rfp:sim.fields.status'),
    ...(showClarifications ? [t('rfp:sim.fields.clarifications')] : []),
    ...(showMyScore
      ? [t('rfp:sim.evaluate.total', { defaultValue: 'Score' })]
      : []),
    ...(showAiScore
      ? [t('rfp:sim.evaluate.ai.score', { defaultValue: 'AI score' })]
      : []),
    ...(showRecommendation
      ? [
          t('rfp:sim.fields.recommendation', {
            defaultValue: 'Recommendation',
          }),
        ]
      : []),
    ...(showActionColumn ? [t('rfp:sim.fields.action')] : []),
  ];

  const body = (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 pt-2.5 pb-1">
        <h2 className="text-sm font-semibold text-brand-ink/55">
          {t('rfp:detail.proposals', { defaultValue: 'Proposals' })}
        </h2>
        {summary ? (
          <p className="text-xs text-brand-muted">
            {t('rfp:detail.proposalVendorCounts', {
              defaultValue:
                '{{notResponded}} not responded, {{declined}} declined',
              notResponded: notRespondedInvitationCount(summary),
              declined: summary.declined,
            })}
          </p>
        ) : null}
      </div>
      <div className="px-3 pb-3">
        <SimTable
          headers={headers}
          compact={compact}
          stickyLast={showActionColumn}
        >
          {visibleProposals.map((row) => {
            const showView =
              !isProposalViewHidden(row.proposalStatus) &&
              (viewOnly || (row.isView === true && Boolean(row.vendorId)));
            const showEvaluate =
              !viewOnly &&
              showMyApprovalsActions &&
              row.canEvaluate === true;
            const showSelect =
              !viewOnly &&
              showMyApprovalsActions &&
              row.canSelectProposal === true;
            const invite = row.vendorId
              ? invitationByVendor.get(row.vendorId)
              : undefined;
            const statusDate = proposalStatusDate(row, invite);
            const clarifyLabel = formatInvitationClarificationLabel(
              row.clarifications?.unanswered ?? 0,
              row.clarifications?.answered ?? 0,
              t,
            );

            return (
              <SimTableRow key={row.id}>
                <SimTd
                  className="min-w-[9rem] max-w-[11rem] sm:min-w-[12rem] sm:max-w-[16rem]"
                  compact={compact}
                >
                  <VendorIdentityCell
                    name={row.name}
                    email={row.email}
                    logoUrl={row.logoUrl}
                    compact={compact}
                    hideEmailOnMobile
                  />
                </SimTd>
                {showProposalNumber ? (
                  <SimTd className="text-brand-muted" compact={compact}>
                    {row.proposalNumber?.trim() || '—'}
                  </SimTd>
                ) : null}
                <SimTd className="tabular-nums" compact={compact}>
                  {formatMoney(row.proposalAmount, currency)}
                </SimTd>
                {!compact ? (
                  <SimTd compact={compact}>{formatDate(statusDate)}</SimTd>
                ) : null}
                <SimTd compact={compact}>
                  <ProposalStatusBadge status={row.proposalStatus} />
                </SimTd>
                {showClarifications ? (
                  <SimTd compact={compact}>{clarifyLabel ?? '—'}</SimTd>
                ) : null}
                {showMyScore ? (
                  <SimTd className="tabular-nums" compact={compact}>
                    {row.myScore != null ? row.myScore : '—'}
                  </SimTd>
                ) : null}
                {showAiScore ? (
                  <SimTd className="tabular-nums" compact={compact}>
                    {row.aiScoreStatus === 'pending'
                      ? t('rfp:sim.evaluate.ai.inProgress', {
                          defaultValue: 'In progress',
                        })
                      : row.aiScoreStatus === 'ready' && row.aiScore != null
                        ? (
                          <span className={scoreTone(row.aiScore)}>
                            {row.aiScore.toFixed(2)}
                          </span>
                        )
                        : '—'}
                  </SimTd>
                ) : null}
                {showRecommendation ? (
                  <SimTd compact={compact}>{formatEnum(row.recommendation)}</SimTd>
                ) : null}
                {showActionColumn ? (
                  <SimTd stickyEnd compact={compact} className="w-max">
                    <div className="flex w-max flex-nowrap items-center gap-1.5">
                      {showView ? (
                        <Button
                          size="sm"
                          variant="outline"
                          className={
                            compact
                              ? 'h-7 shrink-0 cursor-pointer px-2 text-xs'
                              : 'h-8 shrink-0 cursor-pointer px-2.5 text-xs sm:text-sm'
                          }
                          onClick={() => onOpenProposal(row.id, 'view')}
                        >
                          {t('rfp:sim.actions.view')}
                        </Button>
                      ) : null}
                      {showEvaluate ? (
                        <Button
                          size="sm"
                          className={
                            compact
                              ? 'h-7 shrink-0 cursor-pointer px-2 text-xs'
                              : 'h-8 shrink-0 cursor-pointer px-2.5 text-xs sm:text-sm'
                          }
                          onClick={() => onOpenProposal(row.id, 'evaluate')}
                        >
                          {t('rfp:sim.actions.evaluate')}
                        </Button>
                      ) : null}
                      {showSelect ? (
                        <Button
                          size="sm"
                          className={
                            compact
                              ? 'h-7 shrink-0 cursor-pointer px-2 text-xs'
                              : 'h-8 shrink-0 cursor-pointer px-2.5 text-xs sm:text-sm'
                          }
                          onClick={() => onSelectProposal?.(row)}
                        >
                          {t('rfp:sim.actions.select')}
                        </Button>
                      ) : null}
                      {!showView && !showEvaluate && !showSelect ? '—' : null}
                    </div>
                  </SimTd>
                ) : null}
              </SimTableRow>
            );
          })}
        </SimTable>
      </div>
    </>
  );

  if (embedded) {
    return <div className="min-w-0">{body}</div>;
  }

  return (
    <Card
      className={
        compact
          ? 'min-w-0 self-start border-brand-border shadow-md'
          : 'min-w-0 border-brand-border shadow-md'
      }
    >
      {body}
    </Card>
  );
}
