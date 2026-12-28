import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ClockIcon } from '@heroicons/react/24/outline';
import { useTranslation } from '@clm/language';
import { ConfirmDialog } from '../../../components/ConfirmDialog.js';
import { SegmentTabs } from '../../../components/segment-tabs.js';
import { Button } from '../../form-builder/ui/button.js';
import { Card } from '../../form-builder/ui/card.js';
import { Label } from '../../form-builder/ui/label.js';
import { Textarea } from '../../form-builder/ui/textarea.js';
import { toast } from '../../form-builder/lib/toast.js';
import {
  proposalKeys,
  useProposalScopedClarifications,
} from '../../proposals/api/queries.js';
import { formatDate, formatMoney } from '../../proposals/lib/format.js';
import { PROPOSAL_EVALUATION_ACTION } from '../api/proposal-evaluation-api.js';
import {
  useProposalEvaluationAction,
  useRfpProposalDetail,
} from '../api/queries.js';
import { toRfpDetailApiTabType } from '../api/rfp-form-api.js';
import type {
  GetRfpProposalDetailResult,
  RfpDetailCriteria,
  RfpDetailWorkflowStep,
  RfpProposalDetailMyEvaluation,
} from '../api/rfp-form-api.js';
import type { RfpListTab } from '../lib/rfp-list-tabs.js';
import type { SimRecommendation } from '../lib/rfp-lifecycle-sim.js';
import { isOpenClarificationStatus } from '../lib/clarification-messages.js';
import { RecommendationBadge } from './rfp-badges.js';
import {
  totalWeight,
  totalWeightedScore,
  weightedScore,
} from '../lib/eval-weighted-score.js';
import { formatEnum } from '../lib/format-field-value.js';
import { RfpAskClarificationModal } from './rfp-ask-clarification-modal.js';
import type { ProposalDrawerMode } from './rfp-proposals-table.js';
import { RfpDetailsCard } from './rfp-overview-card.js';
import type { OverviewRow } from '../lib/rfp-overview-fields.js';
import { DetailItem, FormSection, PageLoadingPanel } from './procurement-ui.js';
import { ProposalEvaluationHistoryDrawer } from './proposal-evaluation-history-drawer.js';
import { RfpSideDrawer } from './rfp-side-drawer.js';
import {
  toClarificationDocumentPayloads,
  type CategorizedFileRef,
} from '../../proposals/components/categorized-file-upload-field.js';
import { RfpVendorClarificationsPanel } from './rfp-vendor-clarifications-panel.js';
import { SimTable, SimTableRow, SimTd } from './rfp-sim-table.js';
import { ProposalAiReport } from './proposal-ai-report.js';

type DrawerTab =
  | 'proposal'
  | 'documents'
  | 'clarifications'
  | 'compliance'
  | 'evaluation'
  | 'summary';
type PendingAction = 'recommend' | 'do_not_recommend';

function DetailTabCard({
  title,
  count,
  children,
}: {
  title: string;
  count?: number;
  children: ReactNode;
}) {
  return (
    <Card className="w-full min-w-0 border-brand-border shadow-md">
      <div className="flex items-center justify-between gap-2 px-4 pt-2.5 pb-1">
        <h2 className="text-sm font-semibold text-brand-ink/55">{title}</h2>
        {count != null ? (
          <span className="text-[11px] font-medium text-brand-ink/55">
            {count}
          </span>
        ) : null}
      </div>
      <div className="px-4 pt-1 pb-3">{children}</div>
    </Card>
  );
}

function formatScore(n: number | null): string {
  if (n == null) return '—';
  return n.toFixed(2);
}

function filledMyEvaluation(
  value: GetRfpProposalDetailResult['myEvaluation'] | undefined,
): RfpProposalDetailMyEvaluation | null {
  if (!value || !('scores' in value) || !Array.isArray(value.scores)) {
    return null;
  }
  return value as RfpProposalDetailMyEvaluation;
}

function readMyRecommendation(
  value: GetRfpProposalDetailResult['myEvaluation'] | undefined,
): { recommendation: SimRecommendation; comments: string | null } | null {
  if (!value || typeof value !== 'object' || !('recommendation' in value)) {
    return null;
  }
  const rec = asSimRecommendation(value.recommendation ?? null);
  if (!rec) return null;
  return {
    recommendation: rec,
    comments: 'comments' in value ? (value.comments ?? null) : null,
  };
}

function asSimRecommendation(value: string | null): SimRecommendation | null {
  if (
    value === 'recommend' ||
    value === 'do_not_recommend' ||
    value === 'no_recommendation'
  ) {
    return value;
  }
  return null;
}

function MyRecommendationBanner({
  recommendation,
  comments,
  className,
}: {
  recommendation: SimRecommendation;
  comments?: string | null;
  className?: string;
}) {
  const { t } = useTranslation();
  const note = comments?.trim();
  return (
    <div
      className={
        recommendation === 'do_not_recommend'
          ? `space-y-1.5 rounded-lg border border-brand-border border-l-4 border-red-400 bg-red-50 px-3 py-2 ${className ?? ''}`
          : `space-y-1.5 rounded-lg border border-brand-border border-l-4 border-emerald-400 bg-emerald-50 px-3 py-2 ${className ?? ''}`
      }
      role="status"
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold text-brand-ink/55">
          {t('rfp:sim.fields.recommendation', {
            defaultValue: 'Recommendation',
          })}
        </span>
        <RecommendationBadge value={recommendation} />
      </div>
      {note ? (
        <p className="text-sm leading-snug text-foreground">{note}</p>
      ) : null}
    </div>
  );
}

/**
 * Evaluate proposal drawer backed by
 * GET /rfp/:rfpId/proposals/:proposalId/detail?tabType=
 */
export function RfpEvaluateProposalDrawer({
  open,
  proposalId,
  rfpId,
  tabType,
  mode = 'evaluate',
  workflowSteps = [],
  criteria,
  isEvaluationCriteriaEnabled,
  isFinalApprover = false,
  canAwardProposal = false,
  canRespondClarification = false,
  readOnly = false,
  currency,
  onClose,
  onActionSuccess,
  onAward,
}: {
  open: boolean;
  proposalId: string | null;
  rfpId: string;
  tabType: RfpListTab;
  mode?: ProposalDrawerMode;
  workflowSteps?: RfpDetailWorkflowStep[];
  criteria: RfpDetailCriteria[];
  isEvaluationCriteriaEnabled: boolean;
  /** From GET /rfp/:id/detail actions.isFinalApprover */
  isFinalApprover?: boolean;
  /** From GET /rfp/:id/detail actions.canAwardProposal */
  canAwardProposal?: boolean;
  canRespondClarification?: boolean;
  /** Awarded view: proposal / documents / clarifications / summary only, no actions. */
  readOnly?: boolean;
  currency?: string | null;
  onClose: () => void;
  onActionSuccess?: () => void;
  /** Same flow as proposals table Select. */
  onAward?: () => void;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const isViewOnly = readOnly || mode === 'view';
  // Evaluation tab: Evaluate only (View is proposal / documents / clarifications).
  const showEval =
    !isViewOnly &&
    tabType === 'myApprovals' &&
    isEvaluationCriteriaEnabled === true &&
    criteria.length > 0;
  const evalAction = useProposalEvaluationAction(rfpId);

  const rfpProposalQuery = useRfpProposalDetail(
    rfpId,
    proposalId ?? '',
    tabType,
    open && Boolean(proposalId),
  );
  const rfpProposal = rfpProposalQuery.data;
  const isMultiLevelEvaluation = workflowSteps.some(
    (step) => step.kind === 'evaluation',
  );
  const hasSummaryData = (rfpProposal?.evaluationSummary.length ?? 0) > 0;
  /** Awarded read-only; multi-level + Evaluation tab; or final-approver View (Evaluation tab hidden). */
  const showSummaryTab =
    hasSummaryData &&
    (readOnly ||
      (isMultiLevelEvaluation && showEval) ||
      (mode === 'view' && isFinalApprover === true && isMultiLevelEvaluation));
  // Award: rfp detail isFinalApprover + canAward (rfp detail and/or proposal detail).
  const showAward =
    !isViewOnly &&
    isFinalApprover === true &&
    (canAwardProposal === true ||
      rfpProposal?.actions.canAwardProposal === true);

  const tabs = useMemo((): DrawerTab[] => {
    const base: DrawerTab[] = [
      'proposal',
      'documents',
      'clarifications',
      'compliance',
    ];
    if (showEval) base.push('evaluation');
    if (showSummaryTab) base.push('summary');
    return base;
  }, [showEval, showSummaryTab]);

  const [tab, setTab] = useState<DrawerTab>('proposal');
  const [scores, setScores] = useState<Record<string, number | null>>({});
  const [pending, setPending] = useState<PendingAction | null>(null);
  const [commentDraft, setCommentDraft] = useState('');
  const [clarifyOpen, setClarifyOpen] = useState(false);
  const [clarifySubject, setClarifySubject] = useState('');
  const [clarifyDetail, setClarifyDetail] = useState('');
  const [clarifyEndDate, setClarifyEndDate] = useState('');
  const [clarifyFiles, setClarifyFiles] = useState<CategorizedFileRef[]>([]);
  const [clarifyCategoryId, setClarifyCategoryId] = useState('');
  const [showClarifyCategoryError, setShowClarifyCategoryError] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);

  const clarificationsQuery = useProposalScopedClarifications(
    rfpId,
    proposalId ?? '',
    open && Boolean(proposalId),
    toRfpDetailApiTabType(tabType),
  );
  const openClarificationCount = (
    clarificationsQuery.data?.items ?? []
  ).filter((item) => isOpenClarificationStatus(item.status)).length;

  const proposalDetailRows = useMemo(() => {
    const rows = (rfpProposal?.details ?? []).map((field) => ({
      key: field.fieldKey,
      label: field.label?.trim() || field.fieldKey,
      value: field.displayValue?.trim() || '—',
      wide: false,
    }));
    const summary = rfpProposal?.proposal.proposalSummary?.trim();
    const solution = rfpProposal?.proposal.proposedSolution?.trim();
    const leading: OverviewRow[] = [];
    if (summary) {
      leading.push({
        key: 'proposal_summary',
        label: t('rfp:detail.proposalSummary', {
          defaultValue: 'Proposal summary',
        }),
        value: summary,
        wide: false,
        html: true,
      });
    }
    if (solution) {
      leading.push({
        key: 'proposed_solution',
        label: t('rfp:detail.proposedSolution', {
          defaultValue: 'Proposed solution',
        }),
        value: solution,
        wide: false,
        html: true,
      });
    }
    return [...leading, ...rows];
  }, [rfpProposal?.details, rfpProposal?.proposal, t]);

  const documents = useMemo(() => {
    if (rfpProposal?.documents.length) {
      return rfpProposal.documents.map((d) => ({
        name: d.name ?? 'File',
        url: d.downloadUrl,
      }));
    }
    return [] as Array<{ name: string; url: string | null }>;
  }, [rfpProposal?.documents]);

  const actions = rfpProposal?.actions;
  const myEvaluation = filledMyEvaluation(rfpProposal?.myEvaluation);
  const myRecommendation = asSimRecommendation(
    myEvaluation?.recommendation ?? null,
  );
  const savedDecision = readMyRecommendation(rfpProposal?.myEvaluation);
  const total = totalWeightedScore(scores, criteria);
  const weightSum = totalWeight(criteria);

  const scoresComplete =
    !showEval ||
    criteria.every((c) => {
      const s = scores[c.id];
      return s != null && !Number.isNaN(s);
    });

  useEffect(() => {
    if (!open) {
      setPending(null);
      setCommentDraft('');
      setScores({});
      setClarifyOpen(false);
      setClarifySubject('');
      setClarifyDetail('');
      setClarifyEndDate('');
      setClarifyFiles([]);
      setTab('proposal');
      return;
    }
    setTab(
      mode === 'view' && isFinalApprover === true && showSummaryTab
        ? 'summary'
        : showEval
          ? 'evaluation'
          : 'proposal',
    );
    setScores({});
  }, [open, showEval, showSummaryTab, proposalId, mode, isFinalApprover]);

  useEffect(() => {
    if (!open || tabs.includes(tab)) return;
    setTab(tabs[0] ?? 'proposal');
  }, [open, tabs, tab]);

  useEffect(() => {
    if (!open || !showEval || !criteria.length) return;
    if (!rfpProposal || rfpProposal.proposalId !== proposalId) return;
    const mine = filledMyEvaluation(rfpProposal.myEvaluation);
    setScores((prev) => {
      const next = { ...prev };
      for (const c of criteria) {
        if (!(c.id in next)) next[c.id] = null;
      }
      if (mine) {
        for (const row of mine.scores) {
          if (row.score != null && next[row.criteriaId] == null) {
            next[row.criteriaId] = row.score;
          }
        }
      }
      return next;
    });
  }, [open, showEval, criteria, proposalId, rfpProposal]);

  function scorePayload() {
    if (!showEval) return undefined;
    return criteria.map((c) => ({
      criteriaId: c.id,
      score: scores[c.id] ?? 0,
    }));
  }

  async function submitPending(): Promise<void> {
    const comments = commentDraft.trim();
    if (!comments || !pending || !proposalId) return;
    if (showEval && !scoresComplete) {
      toast.error(
        t('rfp:sim.evaluate.scoresRequired', {
          defaultValue: 'Enter a score (0–100) for every criterion.',
        }),
      );
      return;
    }
    try {
      const result = await evalAction.mutateAsync({
        action:
          pending === 'recommend'
            ? PROPOSAL_EVALUATION_ACTION.RECOMMEND
            : PROPOSAL_EVALUATION_ACTION.DO_NOT_RECOMMEND,
        proposalId,
        comments,
        scores: scorePayload(),
      });
      toast.success(
        result.message ||
        (pending === 'recommend'
          ? t('rfp:sim.recommendation.recommend')
          : t('rfp:sim.recommendation.do_not_recommend')),
      );
      setPending(null);
      setCommentDraft('');
      onClose();
      onActionSuccess?.();
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : t('contracts:actionModal.submitFailed', {
            defaultValue: 'Action failed',
          }),
      );
    }
  }

  async function submitClarification(): Promise<void> {
    const subject = clarifySubject.trim();
    const questions = clarifyDetail.trim();
    if (!proposalId || !subject || !questions || !clarifyEndDate.trim()) return;
    if (!clarifyCategoryId.trim()) {
      setShowClarifyCategoryError(true);
      toast.error(
        t('proposals:clarifications.questionCategoryRequired', {
          defaultValue: 'Select a category before sending.',
        }),
      );
      return;
    }
    try {
      const result = await evalAction.mutateAsync({
        action: PROPOSAL_EVALUATION_ACTION.REQUEST_CLARIFICATION,
        proposalId,
        comments: subject,
        questions,
        closedAt: clarifyEndDate.trim(),
        categoryId: clarifyCategoryId,
        documents: toClarificationDocumentPayloads(
          clarifyFiles,
          clarifyCategoryId,
        ),
      });
      toast.success(
        result.message ||
        t('rfp:sim.evaluate.askedToast', {
          defaultValue: 'Clarification sent',
        }),
      );
      setClarifyOpen(false);
      setClarifySubject('');
      setClarifyDetail('');
      setClarifyEndDate('');
      setClarifyFiles([]);
      setClarifyCategoryId('');
      setShowClarifyCategoryError(false);
      setTab('clarifications');
      await queryClient.invalidateQueries({
        queryKey: proposalKeys.proposalClarifications(
          rfpId,
          proposalId,
          toRfpDetailApiTabType(tabType),
        ),
      });
      onActionSuccess?.();
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : t('contracts:actionModal.submitFailed', {
            defaultValue: 'Action failed',
          }),
      );
    }
  }

  const vendorName = rfpProposal?.proposal.vendorName ?? undefined;
  const loading =
    rfpProposalQuery.isPending ||
    (rfpProposalQuery.isFetching && !rfpProposalQuery.data);

  const confirmCopy =
    pending === 'do_not_recommend'
      ? {
        title: t('rfp:sim.evaluate.confirmDoNotRecommendTitle'),
        body: t('rfp:sim.evaluate.confirmDoNotRecommendBody'),
        warning: t('rfp:sim.evaluate.confirmDoNotRecommendWarning'),
        variant: 'destructive' as const,
      }
      : {
        title: t('rfp:sim.evaluate.confirmRecommendTitle'),
        body: t('rfp:sim.evaluate.confirmRecommendBody'),
        warning: t('rfp:sim.evaluate.confirmRecommendWarning'),
        variant: 'default' as const,
      };

  let proposalBody: ReactNode = null;
  if (tab === 'proposal') {
    if (proposalDetailRows.length) {
      proposalBody = (
        <RfpDetailsCard
          title={t('rfp:sim.evaluate.tabs.proposal')}
          rows={proposalDetailRows}
          columns={1}
        />
      );
    } else {
      proposalBody = (
        <DetailTabCard title={t('rfp:sim.evaluate.tabs.proposal')}>
          <p className="text-sm leading-relaxed text-brand-ink/80">
            {rfpProposal?.proposal.proposalSummary?.trim() ||
              t('rfp:sim.evaluate.proposalSummary', {
                vendor: vendorName ?? '',
              })}
          </p>
        </DetailTabCard>
      );
    }
  }

  return (
    <>
      <RfpSideDrawer
        open={open}
        onClose={() => {
          if (pending || clarifyOpen) return;
          onClose();
        }}
        size="lg"
        title={t('rfp:sim.evaluate.title')}
        description={vendorName ?? undefined}
      >
        {loading ? (
          <PageLoadingPanel message={t('common:loading')} />
        ) : rfpProposalQuery.isError ? (
          <p className="text-sm text-danger">
            {rfpProposalQuery.error instanceof Error
              ? rfpProposalQuery.error.message
              : t('proposals:detail.notFound')}
          </p>
        ) : rfpProposal ? (
          <div className="space-y-4">
            {!isViewOnly ? (
              <div className="flex flex-wrap justify-end gap-2">
                {actions?.canRecommend ? (
                  <Button
                    size="sm"
                    variant="success"
                    className="cursor-pointer"
                    disabled={evalAction.isPending}
                    onClick={() => {
                      setCommentDraft('');
                      setPending('recommend');
                    }}
                  >
                    {t('rfp:sim.recommendation.recommend')}
                  </Button>
                ) : null}
                {showAward ? (
                  <Button
                    size="sm"
                    variant="success"
                    className="cursor-pointer"
                    disabled={evalAction.isPending}
                    onClick={() => onAward?.()}
                  >
                    {t('rfp:sim.actions.award', { defaultValue: 'Award' })}
                  </Button>
                ) : null}
                {actions?.canDoNotRecommend ? (
                  <Button
                    size="sm"
                    variant="outline"
                    className="cursor-pointer"
                    disabled={evalAction.isPending}
                    onClick={() => {
                      setCommentDraft('');
                      setPending('do_not_recommend');
                    }}
                  >
                    {t('rfp:sim.recommendation.do_not_recommend')}
                  </Button>
                ) : null}
                {actions?.canAskClarification ? (
                  <Button
                    size="sm"
                    variant="warning"
                    className="cursor-pointer"
                    disabled={evalAction.isPending}
                    onClick={() => setClarifyOpen(true)}
                  >
                    {t('rfp:sim.evaluate.askClarification')}
                    {openClarificationCount > 0 ? (
                      <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-clm-surface/90 px-1.5 text-[11px] font-semibold text-amber-950 dark:text-amber-200">
                        {openClarificationCount}
                      </span>
                    ) : null}
                  </Button>
                ) : null}
              </div>
            ) : null}

            <FormSection
              title={t('rfp:sim.evaluate.proposalInfo')}
              actions={
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="cursor-pointer gap-1.5 border-sky-200 bg-sky-50 text-sky-800 hover:bg-sky-100 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-200 dark:hover:bg-sky-950/60"
                  onClick={() => setHistoryOpen(true)}
                >
                  <ClockIcon className="h-4 w-4" aria-hidden />
                  {t('rfp:sim.workflow.history')}
                </Button>
              }
            >
              <dl className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
                <DetailItem
                  label={t('rfp:sim.fields.vendor')}
                  value={vendorName ?? '—'}
                />
                <DetailItem
                  label={t('rfp:sim.fields.proposalNumber')}
                  value={rfpProposal.proposal.proposalNumber ?? '—'}
                />
                <DetailItem
                  label={t('rfp:sim.fields.amount')}
                  value={formatMoney(
                    rfpProposal.proposal.proposalAmount,
                    currency ?? rfpProposal.proposal.currency,
                  )}
                />
                <DetailItem
                  label={t('rfp:sim.fields.submitted')}
                  value={formatDate(rfpProposal.proposal.submittedDate)}
                />
                <DetailItem
                  label={t('rfp:sim.fields.status')}
                  value={formatEnum(rfpProposal.proposal.proposalStatus)}
                />
              </dl>
            </FormSection>

            {isEvaluationCriteriaEnabled !== true && savedDecision ? (
              <MyRecommendationBanner
                recommendation={savedDecision.recommendation}
                comments={savedDecision.comments}
              />
            ) : null}

            <SegmentTabs
              aria-label={t('rfp:sim.evaluate.sections')}
              value={tabs.includes(tab) ? tab : tabs[0]}
              onChange={(id) => setTab(id as DrawerTab)}
              items={tabs.map((id) => ({
                id,
                label:
                  id === 'summary'
                    ? t('rfp:sim.evaluate.tabs.summary', {
                      defaultValue: 'Evaluation summary',
                    })
                    : t(`rfp:sim.evaluate.tabs.${id}`),
              }))}
            />

            {proposalBody}

            {tab === 'documents' ? (
              <DetailTabCard
                title={t('rfp:sim.evaluate.tabs.documents')}
                count={documents.length}
              >
                {documents.length ? (
                  <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {documents.map((doc, i) => (
                      <li
                        key={`${doc.name}-${i}`}
                        className="rounded-lg border border-brand-border bg-brand-hover px-3 py-2.5 text-sm"
                      >
                        {doc.url ? (
                          <a
                            href={doc.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-medium text-primary hover:underline"
                          >
                            {doc.name}
                          </a>
                        ) : (
                          <span className="font-medium">{doc.name}</span>
                        )}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-brand-muted">
                    {t('rfp:detail.noDocuments', {
                      defaultValue: 'No documents attached.',
                    })}
                  </p>
                )}
              </DetailTabCard>
            ) : null}

            {tab === 'compliance' ? (
              <ProposalAiReport report={rfpProposal?.aiReport} />
            ) : null}

            {tab === 'clarifications' ? (
              <RfpVendorClarificationsPanel
                rfpId={rfpId}
                vendorName={vendorName ?? ''}
                items={clarificationsQuery.data?.items ?? []}
                loading={
                  clarificationsQuery.isPending ||
                  (clarificationsQuery.isFetching && !clarificationsQuery.data)
                }
                errorMessage={
                  clarificationsQuery.isError
                    ? clarificationsQuery.error instanceof Error
                      ? clarificationsQuery.error.message
                      : null
                    : null
                }
                canRespond={!isViewOnly && canRespondClarification}
              />
            ) : null}

            {tab === 'evaluation' && showEval ? (
              <DetailTabCard
                title={t('rfp:sim.evaluate.criteria', {
                  defaultValue: 'Evaluation Criteria',
                })}
              >
                <div className="clm-scroll-table max-h-full">
                  <table className="min-w-[36rem] text-left text-sm">
                    <thead className="border-b border-brand-border text-xs font-semibold text-foreground">
                      <tr>
                        <th className="py-2 pr-3 font-semibold">
                          {t('rfp:sim.evaluate.criteria')}
                        </th>
                        <th className="py-2 pr-3 font-semibold">
                          {t('rfp:sim.evaluate.weight')}
                        </th>
                        <th className="py-2 pr-3 font-semibold">
                          {t('rfp:sim.evaluate.evaluatorScore', {
                            defaultValue: 'Evaluator Score (0–100)',
                          })}
                        </th>
                        <th className="py-2 font-semibold">
                          {t('rfp:sim.evaluate.weighted')}
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {criteria.map((criterion) => {
                        const score = scores[criterion.id] ?? null;
                        const weighted = weightedScore(score, criterion.weight);
                        // ponytail: same 0–100 cap for every criterion (not per-row maxScore)
                        return (
                          <tr
                            key={criterion.id}
                            className="border-b border-brand-border"
                          >
                            <td className="py-2.5 pr-3 font-medium">
                              {criterion.criteria ?? '—'}
                            </td>
                            <td className="py-2.5 pr-3 tabular-nums">
                              {criterion.weight != null
                                ? `${criterion.weight}%`
                                : '—'}
                            </td>
                            <td className="py-2.5 pr-3">
                              <input
                                type="number"
                                min={0}
                                max={100}
                                step={1}
                                className="h-8 w-20 rounded-md border border-brand-border bg-clm-surface px-2 text-sm tabular-nums"
                                value={score ?? ''}
                                onChange={(e) => {
                                  const next =
                                    e.target.value === ''
                                      ? null
                                      : Number(e.target.value);
                                  setScores((prev) => ({
                                    ...prev,
                                    [criterion.id]:
                                      next == null || Number.isNaN(next)
                                        ? null
                                        : Math.min(100, Math.max(0, next)),
                                  }));
                                }}
                              />
                            </td>
                            <td className="py-2.5 tabular-nums">
                              {formatScore(weighted)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot>
                      <tr className="border-t border-brand-border font-semibold">
                        <td className="py-2.5 pr-3">
                          {t('rfp:sim.evaluate.totalScore', {
                            defaultValue: 'Total Score',
                          })}
                        </td>
                        <td className="py-2.5 pr-3 tabular-nums">
                          {weightSum != null ? `${weightSum}%` : '—'}
                        </td>
                        <td className="py-2.5 pr-3" />
                        <td className="py-2.5 tabular-nums">
                          {total != null ? `${formatScore(total)} / 100` : '—'}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
                {myRecommendation ? (
                  <MyRecommendationBanner
                    className="mt-3"
                    recommendation={myRecommendation}
                    comments={myEvaluation?.comments}
                  />
                ) : null}
              </DetailTabCard>
            ) : null}

            {tab === 'summary' && showSummaryTab ? (
              <DetailTabCard
                title={t('rfp:sim.evaluate.tabs.summary', {
                  defaultValue: 'Evaluation summary',
                })}
              >
                <SimTable
                  headers={[
                    t('rfp:sim.fields.evaluator', {
                      defaultValue: 'Evaluator',
                    }),
                    ...(isEvaluationCriteriaEnabled
                      ? [t('rfp:sim.evaluate.total')]
                      : []),
                    t('rfp:sim.fields.recommendation', {
                      defaultValue: 'Recommendation',
                    }),
                    t('rfp:sim.evaluate.comments'),
                    t('rfp:sim.fields.status', { defaultValue: 'Status' }),
                  ]}
                >
                  {rfpProposal.evaluationSummary.map((row) => (
                    <SimTableRow key={row.evaluationId}>
                      <SimTd>{row.evaluatorLabel}</SimTd>
                      {isEvaluationCriteriaEnabled ? (
                        <SimTd className="tabular-nums">
                          {row.score == null ? '—' : row.score}
                        </SimTd>
                      ) : null}
                      <SimTd>{formatEnum(row.recommendation)}</SimTd>
                      <SimTd>{row.comments?.trim() || '—'}</SimTd>
                      <SimTd>{formatEnum(row.proposalStatus)}</SimTd>
                    </SimTableRow>
                  ))}
                </SimTable>
              </DetailTabCard>
            ) : null}
          </div>
        ) : null}
      </RfpSideDrawer>

      <ConfirmDialog
        open={!!pending}
        onOpenChange={(isOpen) => {
          if (!isOpen) {
            setPending(null);
            setCommentDraft('');
          }
        }}
        title={confirmCopy.title}
        description={confirmCopy.body}
        warning={confirmCopy.warning}
        confirmLabel={t('rfp:sim.actions.submit', { defaultValue: 'Submit' })}
        cancelLabel={t('rfp:sim.actions.cancel')}
        variant={confirmCopy.variant}
        confirmDisabled={
          !commentDraft.trim() ||
          evalAction.isPending ||
          (showEval && !scoresComplete)
        }
        onConfirm={() => void submitPending()}
      >
        {showEval && !scoresComplete ? (
          <span className="text-sm text-danger border border-red-500 bg-red-100 p-2 rounded">
            {t('rfp:sim.evaluate.scoresRequired', {
              defaultValue: 'Please enter a score (0–100) for every evaluation criterion from evaluation table before submitting.',
            })}
          </span>
        ) : null}
        <div className="space-y-1.5">
          <Label htmlFor="api-eval-action-comments">
            {t('rfp:sim.evaluate.comments')}
          </Label>
          <Textarea
            id="api-eval-action-comments"
            rows={4}
            value={commentDraft}
            onChange={(e) => setCommentDraft(e.target.value)}
            placeholder={t('rfp:sim.evaluate.commentsPlaceholder')}
          />
        </div>
      </ConfirmDialog>

      <RfpAskClarificationModal
        open={clarifyOpen}
        subject={clarifySubject}
        detail={clarifyDetail}
        endDate={clarifyEndDate}
        files={clarifyFiles}
        categoryId={clarifyCategoryId}
        busy={evalAction.isPending}
        showCategoryError={showClarifyCategoryError}
        onCategoryChange={(next) => {
          setClarifyCategoryId(next);
          setShowClarifyCategoryError(false);
        }}
        onSubjectChange={setClarifySubject}
        onDetailChange={setClarifyDetail}
        onEndDateChange={setClarifyEndDate}
        onFilesChange={setClarifyFiles}
        onClose={() => {
          setClarifyOpen(false);
          setClarifySubject('');
          setClarifyDetail('');
          setClarifyEndDate('');
          setClarifyFiles([]);
          setClarifyCategoryId('');
          setShowClarifyCategoryError(false);
        }}
        onSubmit={() => void submitClarification()}
      />

      {rfpProposal?.proposal.vendorId ? (
        <ProposalEvaluationHistoryDrawer
          rfpId={rfpId}
          vendorId={rfpProposal.proposal.vendorId}
          open={historyOpen}
          onClose={() => setHistoryOpen(false)}
        />
      ) : null}
    </>
  );
}
