/**
 * Optional helper: dense 1..N index by approval id for a pre-sorted chain.
 * Prefer submissionApprovals.levelOrder (runtime) when present.
 * Run check: npx tsx apps/client-api/src/app/form-detail/mappers/runtime-step.mapper.check.ts
 */
export function buildRuntimeStepIndexByApprovalId(
  sortedApprovals: ReadonlyArray<{ id: string }>,
): ReadonlyMap<string, number> {
  return new Map(sortedApprovals.map((a, index) => [a.id, index + 1]));
}
