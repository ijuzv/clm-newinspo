/** Weighted points use the evaluation drawer rule: (score / 100) * weight. */

export type ScorecardCriterion = {
  id: string;
  name: string | null;
  weight: number | null;
};

export type ScorecardScore = {
  evaluationCriteriaId: string;
  suggestedScore: number | null;
  explanation: string | null;
  evidence: AiEvidence[];
};

export type ScorecardRow = {
  criteriaId: string;
  criteria: string | null;
  weight: number | null;
  score: number | null;
  weightedPoints: number | null;
  explanation: string | null;
  evidence: AiEvidence[];
};

export type Scorecard = {
  rows: ScorecardRow[];
  total: number | null;
};

export function weightedPoints(
  score: number | null | undefined,
  weight: number | null | undefined,
): number | null {
  if (
    score == null ||
    weight == null ||
    Number.isNaN(score) ||
    Number.isNaN(weight)
  ) {
    return null;
  }
  return Math.round((score / 100) * weight * 100) / 100;
}

export function totalWeightedPoints(
  rows: Array<{ weightedPoints: number | null }>,
): number | null {
  let sum = 0;
  let any = false;
  for (const row of rows) {
    if (row.weightedPoints == null) continue;
    any = true;
    sum += row.weightedPoints;
  }
  return any ? Math.round(sum * 100) / 100 : null;
}

/** No evaluation criteria means no score rows. Gap labels are not scores. */
export type AiEvidence = {
  kind: string;
  chunkId: string | null;
  fieldKey: string | null;
  label: string | null;
  page: number | null;
  fileName: string | null;
  quote: string | null;
};

export function asEvidence(value: unknown): AiEvidence[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (!item || typeof item !== 'object') return [];
    const row = item as Record<string, unknown>;
    return [
      {
        kind: typeof row.kind === 'string' ? row.kind : 'chunk',
        chunkId: typeof row.chunkId === 'string' ? row.chunkId : null,
        fieldKey: typeof row.fieldKey === 'string' ? row.fieldKey : null,
        label: typeof row.label === 'string' ? row.label : null,
        page: typeof row.page === 'number' ? row.page : null,
        fileName: typeof row.fileName === 'string' ? row.fileName : null,
        quote: typeof row.quote === 'string' ? row.quote : null,
      },
    ];
  });
}

export type AiFinding = {
  fieldKey: string;
  label: string | null;
  result: string;
  explanation: string | null;
  evidence: AiEvidence[];
};

export type AiBenefit = {
  text: string;
  evidence: AiEvidence[];
};

export type AiReport = {
  status: string;
  findings: AiFinding[];
  scorecard: Scorecard | null;
  additionalBenefits: AiBenefit[];
};

export function asBenefits(value: unknown): AiBenefit[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (!item || typeof item !== 'object') return [];
    const row = item as Record<string, unknown>;
    const text = typeof row.text === 'string' ? row.text.trim() : '';
    if (!text) return [];
    return [{ text, evidence: asEvidence(row.evidence) }];
  });
}

export function toAiReport(
  assessment: { status: string } | null,
  findings: AiFinding[],
  criteria: ScorecardCriterion[],
  scores: ScorecardScore[],
  benefits: AiBenefit[] = [],
): AiReport | null {
  console.log('[ai-report] read', assessment?.status ?? 'NO_ROW', {
    findings: findings.length,
    criteria: criteria.length,
    scores: scores.length,
  });
  if (!assessment) return null;
  return {
    status: assessment.status,
    findings: assessment.status === 'ready' ? findings : [],
    scorecard:
      assessment.status === 'ready' ? buildScorecard(criteria, scores) : null,
    additionalBenefits: assessment.status === 'ready' ? benefits : [],
  };
}

export function buildScorecard(
  criteria: ScorecardCriterion[],
  scores: ScorecardScore[],
): Scorecard | null {
  if (!criteria.length) return null;
  const byId = new Map(scores.map((row) => [row.evaluationCriteriaId, row]));
  const rows = criteria.map((criterion) => {
    const score = byId.get(criterion.id);
    const suggested =
      score?.suggestedScore == null || Number.isNaN(score.suggestedScore)
        ? null
        : score.suggestedScore;
    return {
      criteriaId: criterion.id,
      criteria: criterion.name,
      weight: criterion.weight,
      score: suggested,
      weightedPoints: weightedPoints(suggested, criterion.weight),
      explanation: score?.explanation ?? null,
      evidence: score?.evidence ?? [],
    };
  });
  return { rows, total: totalWeightedPoints(rows) };
}
