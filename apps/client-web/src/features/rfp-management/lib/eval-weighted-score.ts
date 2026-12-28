/** Weighted score = (score / 100) * weight. */
export function weightedScore(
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

export function totalWeightedScore(
  scores: Record<string, number | null>,
  criteria: Array<{ id: string; weight: number | null }>,
): number | null {
  let sum = 0;
  let any = false;
  for (const criterion of criteria) {
    const weighted = weightedScore(scores[criterion.id], criterion.weight);
    if (weighted == null) continue;
    any = true;
    sum += weighted;
  }
  return any ? Math.round(sum * 100) / 100 : null;
}

export function totalWeight(
  criteria: Array<{ weight: number | null }>,
): number | null {
  let sum = 0;
  let any = false;
  for (const c of criteria) {
    if (c.weight == null || Number.isNaN(c.weight)) continue;
    any = true;
    sum += c.weight;
  }
  return any ? sum : null;
}
