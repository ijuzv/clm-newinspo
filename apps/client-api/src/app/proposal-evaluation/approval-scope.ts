/**
 * Shared Prisma where-clauses so RFP publish never collides with
 * proposal-evaluation rows on the same rfpSubmissionId.
 *
 * Publish: isProposalEvaluation = false.
 * Evaluation: isProposalEvaluation = true.
 */

export const RFP_PUBLISH_APPROVAL_SCOPE = {
  isProposalEvaluation: false,
} as const;

export const RFP_EVALUATION_APPROVAL_SCOPE = {
  isProposalEvaluation: true,
} as const;
