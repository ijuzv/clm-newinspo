import {
  EVALUATION_APPROVAL_STATUS,
  EVALUATION_LEVEL_TERMINAL_STATUSES,
  EVALUATION_RECOMMENDATION,
  PROPOSAL_STATUS,
} from '../../proposal-evaluation/proposal-evaluation.constants.js';
import {
  weightedTotalScore,
  type ProposalDetailPeaRowForSummary,
} from './evaluation-summary.js';

export const EVAL_COMPARISON_FINAL_STATUS = {
  RECOMMENDED: 'recommended',
  DO_NOT_RECOMMEND: 'do_not_recommend',
  PENDING: 'pending',
} as const;

export type EvalComparisonFinalStatus =
  (typeof EVAL_COMPARISON_FINAL_STATUS)[keyof typeof EVAL_COMPARISON_FINAL_STATUS];

export const EVAL_COMPARISON_CELL_STATUS = {
  RECOMMEND: 'recommend',
  RECOMMEND_WITH_CONDITIONS: 'recommend_with_conditions',
  DO_NOT_RECOMMEND: 'do_not_recommend',
  PENDING: 'pending',
  WAITING: 'waiting',
  SKIPPED: 'skipped',
} as const;

export type EvalComparisonCellStatus =
  (typeof EVAL_COMPARISON_CELL_STATUS)[keyof typeof EVAL_COMPARISON_CELL_STATUS];

export type EvalComparisonEvaluationItem = {
  evaluationId: string;
  levelOrder: number;
  evaluatorLabel: string;
  evaluatorName: string | null;
  recommendation: string | null;
  score: number | null;
  comments: string | null;
  cellStatus: EvalComparisonCellStatus;
};

export type EvalComparisonProposalItem = {
  proposalId: string;
  vendorId: string | null;
  vendorName: string | null;
  proposalStatus: string | null;
  proposalAmount: string | null;
  currency: string | null;
  finalStatus: EvalComparisonFinalStatus;
  score: number | null;
  evaluations: EvalComparisonEvaluationItem[];
};

export type EvalComparisonProposalInput = {
  id: string;
  vendorId: string | null;
  vendorName: string | null;
  status: string | null;
  proposalAmount: string | null;
  currency: string | null;
};

export type EvalComparisonPeaRow = ProposalDetailPeaRowForSummary & {
  proposalSubmissionId: string;
};

const COMPARISON_PROPOSAL_STATUSES = new Set<string>([
  PROPOSAL_STATUS.UNDER_REVIEW,
  PROPOSAL_STATUS.NEED_CLARIFICATION,
]);

export function isComparisonEligibleProposalStatus(
  status: string | null | undefined,
): boolean {
  return status != null && COMPARISON_PROPOSAL_STATUSES.has(status);
}

/** Majority of prior recommend vs do_not_recommend; nulls ignored; tie/empty → pending. */
export function deriveFinalStatusSuggestion(
  recommendations: Array<string | null | undefined>,
): EvalComparisonFinalStatus {
  let recommendCount = 0;
  let doNotRecommendCount = 0;
  for (const rec of recommendations) {
    if (
      rec === EVALUATION_RECOMMENDATION.RECOMMEND ||
      rec === EVALUATION_RECOMMENDATION.RECOMMEND_WITH_CONDITIONS
    ) {
      recommendCount += 1;
    } else if (rec === EVALUATION_RECOMMENDATION.DO_NOT_RECOMMEND) {
      doNotRecommendCount += 1;
    }
  }
  if (recommendCount === 0 && doNotRecommendCount === 0) {
    return EVAL_COMPARISON_FINAL_STATUS.PENDING;
  }
  if (recommendCount > doNotRecommendCount) {
    return EVAL_COMPARISON_FINAL_STATUS.RECOMMENDED;
  }
  if (doNotRecommendCount > recommendCount) {
    return EVAL_COMPARISON_FINAL_STATUS.DO_NOT_RECOMMEND;
  }
  return EVAL_COMPARISON_FINAL_STATUS.PENDING;
}

export function deriveEvalCellStatus(
  row: {
    recommendation: string | null;
    status: string | null;
    submissionApprovalId: string | null;
  },
  pendingNonFinalApprovalId: string | null,
): EvalComparisonCellStatus {
  if (row.recommendation === EVALUATION_RECOMMENDATION.RECOMMEND) {
    return EVAL_COMPARISON_CELL_STATUS.RECOMMEND;
  }
  if (
    row.recommendation === EVALUATION_RECOMMENDATION.RECOMMEND_WITH_CONDITIONS
  ) {
    return EVAL_COMPARISON_CELL_STATUS.RECOMMEND_WITH_CONDITIONS;
  }
  if (row.recommendation === EVALUATION_RECOMMENDATION.DO_NOT_RECOMMEND) {
    return EVAL_COMPARISON_CELL_STATUS.DO_NOT_RECOMMEND;
  }

  if (
    row.status === EVALUATION_APPROVAL_STATUS.SKIPPED ||
    (EVALUATION_LEVEL_TERMINAL_STATUSES as string[]).includes(row.status ?? '')
  ) {
    return EVAL_COMPARISON_CELL_STATUS.SKIPPED;
  }

  if (
    pendingNonFinalApprovalId &&
    row.submissionApprovalId === pendingNonFinalApprovalId
  ) {
    return EVAL_COMPARISON_CELL_STATUS.PENDING;
  }
  return EVAL_COMPARISON_CELL_STATUS.WAITING;
}

function averageScores(scores: number[]): number | null {
  if (scores.length === 0) return null;
  return (
    Math.round(
      (scores.reduce((a, b) => a + b, 0) / scores.length) * 10,
    ) / 10
  );
}

/**
 * Flat comparison payload for final approver.
 * Non-final PEA rows only; single-level workflows yield empty evaluations[].
 */
export function buildEvaluationComparisonProposals(input: {
  proposals: EvalComparisonProposalInput[];
  peaRows: EvalComparisonPeaRow[];
  pendingNonFinalApprovalId: string | null;
}): EvalComparisonProposalItem[] {
  return input.proposals
    .filter((p) => isComparisonEligibleProposalStatus(p.status))
    .map((p) => {
      const evaluations = input.peaRows
        .filter(
          (r) =>
            r.proposalSubmissionId === p.id && r.isFinalApprover !== true,
        )
        .sort((a, b) => a.levelOrder - b.levelOrder)
        .map((row) => {
          const score = weightedTotalScore(row.proposalEvaluationScores);
          return {
            evaluationId: row.id,
            levelOrder: row.levelOrder,
            evaluatorLabel: row.evaluatorLabel,
            evaluatorName: row.evaluatorName ?? null,
            recommendation: row.recommendation ?? null,
            score,
            comments: row.comments ?? null,
            cellStatus: deriveEvalCellStatus(
              row,
              input.pendingNonFinalApprovalId,
            ),
          };
        });

      const scoreValues = evaluations
        .map((e) => e.score)
        .filter((s): s is number => s != null);

      return {
        proposalId: p.id,
        vendorId: p.vendorId,
        vendorName: p.vendorName,
        proposalStatus: p.status,
        proposalAmount: p.proposalAmount,
        currency: p.currency,
        finalStatus: deriveFinalStatusSuggestion(
          evaluations.map((e) => e.recommendation),
        ),
        score: averageScores(scoreValues),
        evaluations,
      };
    });
}
