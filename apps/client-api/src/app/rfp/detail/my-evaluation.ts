import { RFP_STATUS } from '../rfp-status.js';
import { EVALUATION_LEVEL_TERMINAL_STATUSES } from '../../proposal-evaluation/proposal-evaluation.constants.js';
import {
  buildHistoricalProposalEvaluationSummary,
  buildProposalEvaluationSummaryItems,
  type ProposalDetailEvaluationSummaryItem,
  type ProposalDetailPeaRowForSummary,
} from './evaluation-summary.js';
import { RFP_DETAIL_TAB_TYPES } from './constants/tab-types.js';

export type MyEvaluationCriteriaInput = {
  id: string;
  criteriaName: string | null;
  description: string | null;
  weight: number | null;
  maximumScore: number | null;
};

export type MyEvaluationScoreInput = {
  evaluationCriteriaId: string;
  score: { toString(): string } | number | null;
};

export type MyEvaluationPeaInput = {
  recommendation: string | null;
  comments: string | null;
} | null;

export type MyEvaluationScore = {
  criteriaId: string;
  criteria: string | null;
  description: string | null;
  weight: number | null;
  maximumScore: number | null;
  score: number | null;
};

export type MyEvaluationFilled = {
  recommendation: string | null;
  comments: string | null;
  scores: MyEvaluationScore[];
};

export type MyEvaluation = MyEvaluationFilled | Record<string, never>;

function toNumberOrNull(
  value: { toString(): string } | number | null | undefined,
): number | null {
  if (value == null) return null;
  const n = typeof value === 'number' ? value : Number(value.toString());
  return Number.isFinite(n) ? n : null;
}

/** Empty `{}` when not eligible; otherwise criteria catalog left-joined with scores. */
export function buildMyEvaluation(input: {
  eligible: boolean;
  criteria: MyEvaluationCriteriaInput[];
  pea: MyEvaluationPeaInput;
  scores: MyEvaluationScoreInput[];
}): MyEvaluation {
  if (!input.eligible) return {};

  const scoreByCriteriaId = new Map<string, number | null>();
  for (const row of input.scores) {
    scoreByCriteriaId.set(row.evaluationCriteriaId, toNumberOrNull(row.score));
  }

  return {
    recommendation: input.pea?.recommendation ?? null,
    comments: input.pea?.comments ?? null,
    scores: input.criteria.map((c) => ({
      criteriaId: c.id,
      criteria: c.criteriaName,
      description: c.description,
      weight: c.weight,
      maximumScore: c.maximumScore,
      score: scoreByCriteriaId.has(c.id)
        ? (scoreByCriteriaId.get(c.id) ?? null)
        : null,
    })),
  };
}

export type EvalWorkflowApproval = {
  id: string;
  isFinalApprover: boolean;
};

export type ProposalPeaRow = ProposalDetailPeaRowForSummary & {
  proposalEvaluationScores: MyEvaluationScoreInput[];
};

export function isSingleLevelEvalWorkflow(
  evalApprovals: EvalWorkflowApproval[],
): boolean {
  return evalApprovals.length === 1 && evalApprovals[0]?.isFinalApprover === true;
}

export function isSubmittedEvaluationPea(pea: {
  evaluatorID: string | null;
  status: string | null;
}): boolean {
  if (pea.evaluatorID == null) return false;
  return (EVALUATION_LEVEL_TERMINAL_STATUSES as string[]).includes(
    pea.status ?? '',
  );
}

export function resolveProposalEvaluationDetail(input: {
  tabType: string;
  rfpStatus: string;
  evalApprovals: EvalWorkflowApproval[];
  pendingEval: { id: string; isFinalApprover: boolean } | null;
  actorInPendingBucket: boolean;
  actorProfileId: string;
  criteria: MyEvaluationCriteriaInput[];
  peaRows: ProposalPeaRow[];
}): {
  myEvaluation: MyEvaluation;
  evaluationSummary: ProposalDetailEvaluationSummaryItem[];
} {
  const empty: {
    myEvaluation: MyEvaluation;
    evaluationSummary: ProposalDetailEvaluationSummaryItem[];
  } = { myEvaluation: {}, evaluationSummary: [] };

  if (input.rfpStatus === RFP_STATUS.AWARDED) {
    return {
      myEvaluation: {},
      evaluationSummary: buildHistoricalProposalEvaluationSummary(
        input.peaRows,
      ),
    };
  }

  if (input.rfpStatus !== RFP_STATUS.UNDER_EVALUATION) return empty;
  if (isSingleLevelEvalWorkflow(input.evalApprovals)) return empty;

  const pendingId = input.pendingEval?.id ?? null;
  const summaryRows = buildProposalEvaluationSummaryItems(
    input.peaRows,
    pendingId,
  );

  if (input.tabType === RFP_DETAIL_TAB_TYPES.APPROVE_LIST) {
    if (!input.pendingEval || !input.actorInPendingBucket) return empty;

    if (input.pendingEval.isFinalApprover) {
      return { myEvaluation: {}, evaluationSummary: summaryRows };
    }

    const pendingPea = input.peaRows.find(
      (r) => r.submissionApprovalId === input.pendingEval!.id,
    );
    const submittedByActor =
      pendingPea != null &&
      pendingPea.evaluatorID === input.actorProfileId &&
      isSubmittedEvaluationPea(pendingPea);

    if (submittedByActor) {
      return {
        myEvaluation: buildMyEvaluation({
          eligible: true,
          criteria: input.criteria,
          pea: {
            recommendation: pendingPea.recommendation,
            comments: pendingPea.comments,
          },
          scores: pendingPea.proposalEvaluationScores,
        }),
        evaluationSummary: [],
      };
    }

    return {
      myEvaluation: buildMyEvaluation({
        eligible: true,
        criteria: input.criteria,
        pea: null,
        scores: [],
      }),
      evaluationSummary: [],
    };
  }

  return { myEvaluation: {}, evaluationSummary: summaryRows };
}
