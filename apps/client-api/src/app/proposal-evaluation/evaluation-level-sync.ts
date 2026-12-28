import { computeSlaExceedsAt, SUBMISSION_APPROVAL_STATUS } from '@clm/workflow';
import type { Prisma } from '@clm/client-database';
import { RFP_EVALUATION_APPROVAL_SCOPE } from './approval-scope.js';
import {
  EVALUATION_APPROVAL_STATUS,
  EVALUATION_LEVEL_TERMINAL_STATUSES,
} from './proposal-evaluation.constants.js';

type Db = Prisma.TransactionClient;

export function isEvaluationLevelTerminal(
  status: string | null | undefined,
): boolean {
  return (
    status != null &&
    (EVALUATION_LEVEL_TERMINAL_STATUSES as string[]).includes(status)
  );
}

/**
 * Advance the shared evaluation level when every non-withdrawn row for this
 * submissionApprovalId is terminal: approve the step and open the next level.
 *
 * Call only from COMPLETE_ALL / SKIP (bulk). Per-proposal recommend /
 * do-not-recommend / clarification must not call this — approvers may revise
 * several proposals before explicitly completing the level.
 */
export async function syncOpenNextEvaluationLevel(
  tx: Db,
  input: {
    rfpSubmissionId: string;
    submissionApprovalId: string;
    completedLevelOrder: number;
    actorId: string | null;
    now?: Date;
  },
): Promise<{ advanced: boolean; nextLevelOrder: number | null }> {
  const now = input.now ?? new Date();

  const levelRows = await tx.proposalEvaluationApproval.findMany({
    where: {
      submissionApprovalId: input.submissionApprovalId,
      isActive: true,
      status: { not: EVALUATION_APPROVAL_STATUS.WITHDRAWN },
    },
    select: { id: true, status: true },
  });
  if (levelRows.length === 0) {
    return { advanced: false, nextLevelOrder: null };
  }

  const allDone = levelRows.every((r) => isEvaluationLevelTerminal(r.status));
  if (!allDone) {
    return { advanced: false, nextLevelOrder: null };
  }

  await tx.submissionApprovals.update({
    where: { id: input.submissionApprovalId },
    data: {
      approvalStatus: SUBMISSION_APPROVAL_STATUS.APPROVED,
      actionAt: now,
      updatedBy: input.actorId,
      updatedAt: now,
    },
  });

  const nextLevelOrder = input.completedLevelOrder + 1;
  const nextApproval = await tx.submissionApprovals.findFirst({
    where: {
      rfpSubmissionId: input.rfpSubmissionId,
      ...RFP_EVALUATION_APPROVAL_SCOPE,
      isActive: true,
      levelOrder: nextLevelOrder,
      approvalStatus: SUBMISSION_APPROVAL_STATUS.UPCOMING,
    },
  });
  if (!nextApproval) {
    return { advanced: false, nextLevelOrder: null };
  }

  const slaExceedsAt = computeSlaExceedsAt(
    {
      slaEnabled: nextApproval.slaEnabled,
      slaDuration: nextApproval.slaDuration,
      slaUnit: nextApproval.slaUnit,
    },
    now,
  );
  await tx.submissionApprovals.update({
    where: { id: nextApproval.id },
    data: {
      approvalStatus: SUBMISSION_APPROVAL_STATUS.PENDING,
      slaExceedsAt,
      updatedBy: input.actorId,
      updatedAt: now,
    },
  });

  // Open this level's evaluation cards (skip already-withdrawn).
  await tx.proposalEvaluationApproval.updateMany({
    where: {
      submissionApprovalId: nextApproval.id,
      isActive: true,
      status: EVALUATION_APPROVAL_STATUS.UPCOMING,
    },
    data: {
      status: EVALUATION_APPROVAL_STATUS.PENDING,
      updatedBy: input.actorId,
      updatedAt: now,
    },
  });

  return { advanced: true, nextLevelOrder };
}

/**
 * Vendor withdraw: mark current + future evaluation rows withdrawn so they
 * never appear on later levels and cannot block level sync.
 */
export async function markProposalEvaluationWithdrawn(
  tx: Db,
  input: {
    rfpSubmissionId: string;
    proposalSubmissionId: string;
    actorId: string | null;
    now?: Date;
  },
): Promise<void> {
  const now = input.now ?? new Date();
  await tx.proposalEvaluationApproval.updateMany({
    where: {
      rfpSubmissionId: input.rfpSubmissionId,
      proposalSubmissionId: input.proposalSubmissionId,
      isActive: true,
      status: {
        in: [
          EVALUATION_APPROVAL_STATUS.PENDING,
          EVALUATION_APPROVAL_STATUS.UPCOMING,
          EVALUATION_APPROVAL_STATUS.UNDER_REVIEW,
          EVALUATION_APPROVAL_STATUS.DRAFT,
          EVALUATION_APPROVAL_STATUS.SUBMITTED,
        ],
      },
    },
    data: {
      status: EVALUATION_APPROVAL_STATUS.WITHDRAWN,
      updatedBy: input.actorId,
      updatedAt: now,
    },
  });
}

