const STAR_COUNT = 5;

/**
 * Consensus filled stars: (recommend weight ÷ all evaluators) × 5.
 * Skipped / pending / do-not-recommend count in the denominator as 0 weight.
 */
export function consensusStarFill(
  evaluations: ReadonlyArray<{ cellStatus: string }>,
): number {
  if (evaluations.length === 0) return 0;
  let recommendWeight = 0;
  for (const ev of evaluations) {
    const key = ev.cellStatus.toLowerCase();
    if (
      key === 'recommend' ||
      key === 'recommended' ||
      key === 'approved'
    ) {
      recommendWeight += 1;
    } else if (key === 'recommend_with_conditions') {
      recommendWeight += 0.5;
    }
  }
  return (recommendWeight / evaluations.length) * STAR_COUNT;
}

export const CONSENSUS_STAR_COUNT = STAR_COUNT;
