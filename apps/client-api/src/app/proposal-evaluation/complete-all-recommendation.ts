/**
 * COMPLETE_ALL gate: every current-level pending / under_review evaluation row
 * must already have recommend or do_not_recommend. SKIP does not use this.
 */
import {
  EVALUATION_APPROVAL_STATUS,
  EVALUATION_RECOMMENDATION,
  type EvaluationApprovalStatus,
  type EvaluationRecommendation,
} from './proposal-evaluation.constants.js';

/** Current-level rows that still need a decision before Complete All. */
export const COMPLETE_ALL_MUST_DECIDE_STATUSES: EvaluationApprovalStatus[] = [
  EVALUATION_APPROVAL_STATUS.PENDING,
  EVALUATION_APPROVAL_STATUS.UNDER_REVIEW,
];

const VALID_COMPLETE_ALL_RECOMMENDATIONS = new Set<string>([
  EVALUATION_RECOMMENDATION.RECOMMEND,
  EVALUATION_RECOMMENDATION.DO_NOT_RECOMMEND,
]);

export type CompleteAllRecommendationRow = {
  status: string | null;
  recommendation: string | null;
  vendorName: string | null;
};

export function isCompleteAllMustDecideStatus(
  status: string | null | undefined,
): boolean {
  return (
    status != null &&
    (COMPLETE_ALL_MUST_DECIDE_STATUSES as string[]).includes(status)
  );
}

export function isValidCompleteAllRecommendation(
  recommendation: string | null | undefined,
): recommendation is EvaluationRecommendation {
  return (
    recommendation != null &&
    VALID_COMPLETE_ALL_RECOMMENDATIONS.has(recommendation)
  );
}

/** Vendor names still missing recommend / do not recommend on this level. */
export function vendorsMissingCompleteAllDecision(
  rows: CompleteAllRecommendationRow[],
): string[] {
  const names: string[] = [];
  for (const row of rows) {
    if (!isCompleteAllMustDecideStatus(row.status)) continue;
    if (isValidCompleteAllRecommendation(row.recommendation)) continue;
    names.push(row.vendorName?.trim() || 'a vendor');
  }
  return names;
}

export function buildMissingCompleteAllRecommendationMessage(
  vendorNames: string[],
): string {
  if (vendorNames.length === 0) return '';
  if (vendorNames.length === 1) {
    return `${vendorNames[0]} still has not performed recommend or do not recommend.`;
  }
  return `${vendorNames.join(', ')} still have not performed recommend or do not recommend.`;
}
