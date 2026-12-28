import {
  EVALUATION_APPROVAL_STATUS,
  EVALUATION_LEVEL_TERMINAL_STATUSES,
  EVALUATION_RECOMMENDATION,
} from '../../proposal-evaluation/proposal-evaluation.constants.js';

export type ProposalDetailEvaluationSummaryItem = {
  evaluationId: string;
  evaluatorLabel: string;
  evaluatorName: string | null;
  score: number | null;
  recommendation: string | null;
  comments: string | null;
  proposalStatus: string | null;
};

export type ProposalDetailPeaRowForSummary = {
  id: string;
  submissionApprovalId: string | null;
  evaluatorID: string | null;
  status: string | null;
  recommendation: string | null;
  comments: string | null;
  proposalEvaluationScores: Array<{ score: unknown; weight: unknown }>;
  levelOrder: number;
  evaluatorLabel: string;
  evaluatorName: string | null;
  isFinalApprover: boolean;
};

function isSubmittedPeaRow(pea: {
  evaluatorID: string | null;
  status: string | null;
}): boolean {
  if (pea.evaluatorID == null) return false;
  return (EVALUATION_LEVEL_TERMINAL_STATUSES as string[]).includes(
    pea.status ?? '',
  );
}

/** Per-proposal detail summary: submitted non-final levels before current pending. */
export function buildProposalEvaluationSummaryItems(
  rows: ProposalDetailPeaRowForSummary[],
  pendingApprovalId: string | null,
): ProposalDetailEvaluationSummaryItem[] {
  return rows
    .filter((row) => {
      if (row.isFinalApprover) return false;
      if (pendingApprovalId && row.submissionApprovalId === pendingApprovalId) {
        return false;
      }
      return isSubmittedPeaRow(row);
    })
    .sort((a, b) => a.levelOrder - b.levelOrder)
    .map((row) => ({
      evaluationId: row.id,
      evaluatorLabel: row.evaluatorLabel,
      evaluatorName: row.evaluatorName ?? null,
      score: weightedTotalScore(row.proposalEvaluationScores),
      recommendation: row.recommendation ?? null,
      comments: row.comments ?? null,
      proposalStatus: row.status ?? null,
    }));
}

/** Post-award per-proposal summary: all submitted levels including final approver. */
export function buildHistoricalProposalEvaluationSummary(
  rows: ProposalDetailPeaRowForSummary[],
): ProposalDetailEvaluationSummaryItem[] {
  return rows
    .filter(
      (row) =>
        isSubmittedPeaRow(row) &&
        row.status !== EVALUATION_APPROVAL_STATUS.WITHDRAWN,
    )
    .sort((a, b) => a.levelOrder - b.levelOrder)
    .map((row) => ({
      evaluationId: row.id,
      evaluatorLabel: row.evaluatorLabel,
      evaluatorName: row.evaluatorName ?? null,
      score: weightedTotalScore(row.proposalEvaluationScores),
      recommendation: row.recommendation ?? null,
      comments: row.comments ?? null,
      proposalStatus: row.status ?? null,
    }));
}

export function weightedTotalScore(
  scores: Array<{ score: unknown; weight: unknown }>,
): number | null {
  if (!scores.length) return null;
  let total = 0;
  let any = false;
  for (const row of scores) {
    const score = Number(row.score);
    const weight = Number(row.weight);
    if (!Number.isFinite(score) || !Number.isFinite(weight)) continue;
    any = true;
    total += (score * weight) / 100;
  }
  if (!any) return null;
  return Math.round(total * 10) / 10;
}

export type EvalApprovalRowForSummary = {
  proposalSubmissionId: string;
  submissionApprovalId: string | null;
  evaluatorID: string | null;
  recommendation: string | null;
  proposalEvaluationScores: Array<{ score: unknown; weight: unknown }>;
  evaluatorName: string | null;
  isFinalApprover: boolean;
};

export function viewerRecommendationAtPending(input: {
  rows: EvalApprovalRowForSummary[];
  proposalId: string;
  pendingApprovalId: string | null;
  viewerProfileId: string;
}): { recommendation: string | null; myScore: number | null } {
  const empty = { recommendation: null, myScore: null };
  if (!input.pendingApprovalId) return empty;
  const row = input.rows.find(
    (r) =>
      r.proposalSubmissionId === input.proposalId &&
      r.submissionApprovalId === input.pendingApprovalId,
  );
  if (!row || row.evaluatorID !== input.viewerProfileId) return empty;
  return {
    recommendation: row.recommendation ?? null,
    myScore: weightedTotalScore(row.proposalEvaluationScores),
  };
}

export type EvaluationSummaryItem = {
  proposalId: string;
  vendorId: string | null;
  vendorName: string | null;
  averageScore: number | null;
  recommendedCount: number;
  totalEvaluators: number;
  evaluatorNames: string[];
};

export function buildEvaluationSummary(input: {
  proposals: Array<{
    id: string;
    vendorId: string | null;
    vendorName: string | null;
  }>;
  rows: EvalApprovalRowForSummary[];
  /** Distinct non-final shared eval level count for this RFP. */
  nonFinalLevelCount: number;
}): EvaluationSummaryItem[] {
  const totalEvaluators = Math.max(0, input.nonFinalLevelCount);
  return input.proposals.map((p) => {
    const nonFinal = input.rows.filter(
      (r) =>
        r.proposalSubmissionId === p.id &&
        r.isFinalApprover !== true &&
        r.submissionApprovalId != null,
    );
    const scores: number[] = [];
    const names: string[] = [];
    let recommendedCount = 0;
    for (const row of nonFinal) {
      const score = weightedTotalScore(row.proposalEvaluationScores);
      if (score != null) scores.push(score);
      if (row.recommendation === EVALUATION_RECOMMENDATION.RECOMMEND) {
        recommendedCount += 1;
        const name = row.evaluatorName?.trim();
        if (name) names.push(name);
      }
    }
    const averageScore =
      scores.length === 0
        ? null
        : Math.round(
            (scores.reduce((a, b) => a + b, 0) / scores.length) * 10,
          ) / 10;
    return {
      proposalId: p.id,
      vendorId: p.vendorId,
      vendorName: p.vendorName,
      averageScore,
      recommendedCount,
      totalEvaluators,
      evaluatorNames: names,
    };
  });
}

export function findPendingSharedEvalApproval<
  T extends {
    id: string;
    isProposalEvaluation?: boolean | null;
    approvalStatus: string;
    levelOrder: number;
    isFinalApprover: boolean;
  },
>(approvals: T[], pendingStatus: string): T | null {
  const pending = approvals
    .filter(
      (a) =>
        a.isProposalEvaluation === true && a.approvalStatus === pendingStatus,
    )
    .sort((a, b) => a.levelOrder - b.levelOrder);
  return pending[0] ?? null;
}
