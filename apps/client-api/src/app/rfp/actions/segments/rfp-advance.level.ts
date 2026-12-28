import type { Prisma, PrismaClient } from '@clm/client-database';
import { SUBMISSION_APPROVAL_STATUS, computeSlaExceedsAt } from '@clm/workflow';
import type { PendingApprovalSnapshot } from '../../../form-actions/form-action-engine/validators/common.validation.js';
import { RFP_STATUS } from '../../rfp-status.js';

type Db = Prisma.TransactionClient | PrismaClient;

export type RfpAdvanceResult = {
  formStatus: string;
  levelStatus: string;
  levelCompleted: boolean;
  message: string;
};

/** Lowest upcoming RFP level → pending (+ SLA). */
export async function openNextRfpUpcomingLevel(
  db: Db,
  rfpSubmissionId: string,
  actorId: string | null,
  now: Date = new Date(),
): Promise<boolean> {
  const upcoming = await db.submissionApprovals.findMany({
    where: {
      rfpSubmissionId,
      isProposalEvaluation: false,
      isActive: true,
      approvalStatus: SUBMISSION_APPROVAL_STATUS.UPCOMING,
    },
  });
  upcoming.sort((a, b) => a.levelOrder - b.levelOrder);
  const nextLevel = upcoming[0];
  if (!nextLevel) return false;

  const slaExceedsAt = computeSlaExceedsAt(
    {
      slaEnabled: nextLevel.slaEnabled,
      slaDuration: nextLevel.slaDuration,
      slaUnit: nextLevel.slaUnit,
    },
    now,
  );
  await db.submissionApprovals.update({
    where: { id: nextLevel.id },
    data: {
      approvalStatus: SUBMISSION_APPROVAL_STATUS.PENDING,
      slaExceedsAt,
      updatedBy: actorId,
      updatedAt: now,
    },
  });
  return true;
}

/**
 * After a level is fully approved: open next RFP level or publish.
 * RFP has no parent `esign-initiated` status — e-sign stays on the level.
 */
export async function completeApprovedRfpLevel(
  tx: Db,
  input: {
    rfpSubmissionId: string;
    approval: PendingApprovalSnapshot;
    actorId: string | null;
    comments: string | null;
    witnessName?: string | null;
    witnessEmail?: string | null;
    signaturesAlreadyDone?: boolean;
    actionStamp?: { userId: string | null; delegateUserId: string | null };
  },
): Promise<RfpAdvanceResult> {
  const now = new Date();
  const { approval, rfpSubmissionId, actorId } = input;
  const stamp = input.actionStamp ?? {
    userId: actorId,
    delegateUserId: null,
  };

  if (approval.esignEnabled && !input.signaturesAlreadyDone) {
    await tx.submissionApprovals.update({
      where: { id: approval.id },
      data: {
        approvalStatus: SUBMISSION_APPROVAL_STATUS.ESIGN_INITIATED,
        userId: stamp.userId,
        delegateUserId: stamp.delegateUserId,
        actionAt: now,
        comments: input.comments,
        witnessName: input.witnessName ?? undefined,
        witnessEmail: input.witnessEmail ?? undefined,
        updatedBy: actorId,
        updatedAt: now,
      },
    });
    return {
      formStatus: RFP_STATUS.PENDING_APPROVAL,
      levelStatus: SUBMISSION_APPROVAL_STATUS.ESIGN_INITIATED,
      levelCompleted: true,
      message: 'E-sign initiated; RFP stays pending approval',
    };
  }

  await tx.submissionApprovals.update({
    where: { id: approval.id },
    data: {
      approvalStatus: SUBMISSION_APPROVAL_STATUS.APPROVED,
      userId: stamp.userId,
      delegateUserId: stamp.delegateUserId,
      actionAt: now,
      comments: input.comments,
      witnessName: input.witnessName ?? undefined,
      witnessEmail: input.witnessEmail ?? undefined,
      updatedBy: actorId,
      updatedAt: now,
    },
  });

  if (approval.isFinalApprover) {
    await tx.rfpSubmissions.update({
      where: { id: rfpSubmissionId },
      data: {
        rfpStatus: RFP_STATUS.PUBLISHED,
        updatedBy: actorId,
        updatedAt: now,
      },
    });
    return {
      formStatus: RFP_STATUS.PUBLISHED,
      levelStatus: SUBMISSION_APPROVAL_STATUS.APPROVED,
      levelCompleted: true,
      message: 'Final level approved; RFP published',
    };
  }

  const openedNext = await openNextRfpUpcomingLevel(
    tx,
    rfpSubmissionId,
    actorId,
    now,
  );
  return {
    formStatus: RFP_STATUS.PENDING_APPROVAL,
    levelStatus: SUBMISSION_APPROVAL_STATUS.APPROVED,
    levelCompleted: true,
    message: openedNext
      ? 'Level approved; next level is now pending'
      : 'Level approved; no upcoming level found',
  };
}
