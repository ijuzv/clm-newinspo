import type { Prisma, PrismaClient } from '@clm/client-database';
import {
  FORM_SUBMISSION_STATUS,
  SUBMISSION_APPROVAL_STATUS,
  computeSlaExceedsAt,
  resolveFormStatusAfterFinalApproval,
} from '@clm/workflow';
import type { PendingApprovalSnapshot } from '../validators/common.validation.js';

type Db = Prisma.TransactionClient | PrismaClient;

export type AdvanceResult = {
  formStatus: string;
  levelStatus: string;
  levelCompleted: boolean;
  message: string;
  needsEsignInitiate?: boolean;
};

/** Lowest upcoming level → pending (+ SLA). Returns true if a next level was opened. */
export async function openNextUpcomingLevel(
  db: Db,
  formId: string,
  actorId: string | null,
  now: Date = new Date(),
): Promise<boolean> {
  const upcoming = await db.submissionApprovals.findMany({
    where: {
      submissionId: formId,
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
 * After a level is fully approved: esign stub, or open next level / finalize form.
 * `signaturesAlreadyDone`: group e-sign quorum already collected per-voter signatures —
 * skip parent/form ESIGN_INITIATED and mark approved + advance.
 */
export async function completeApprovedLevel(
  tx: Db,
  input: {
    formId: string;
    approval: PendingApprovalSnapshot;
    actorId: string | null;
    comments: string | null;
    witnessName?: string | null;
    witnessEmail?: string | null;
    signaturesAlreadyDone?: boolean;
    actionStamp?: { userId: string | null; delegateUserId: string | null };
    /** SLA cron only — human approve path leaves this unset/false. */
    isAutoApproved?: boolean;
  },
): Promise<AdvanceResult> {
  const now = new Date();
  const { approval, formId, actorId } = input;
  const isAutoApproved = !!input.isAutoApproved;
  const stamp = input.actionStamp ?? {
    userId: isAutoApproved ? null : actorId,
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

    await tx.formSubmission.update({
      where: { id: formId },
      data: {
        status: FORM_SUBMISSION_STATUS.ESIGN_INITIATED,
        updatedBy: actorId,
        updatedAt: now,
      },
    });

    // Envelope + invite happen after this transaction commits.
    return {
      formStatus: FORM_SUBMISSION_STATUS.ESIGN_INITIATED,
      levelStatus: SUBMISSION_APPROVAL_STATUS.ESIGN_INITIATED,
      levelCompleted: true,
      needsEsignInitiate: true,
      message: 'E-sign initiated',
    };
  }

  await tx.submissionApprovals.update({
    where: { id: approval.id },
    data: {
      approvalStatus: SUBMISSION_APPROVAL_STATUS.APPROVED,
      // Auto-approve: no human actor — leave userId null (SYSTEM_USER_ID is not a profile FK).
      userId: isAutoApproved ? null : stamp.userId,
      delegateUserId: isAutoApproved ? null : stamp.delegateUserId,
      actionAt: now,
      comments: input.comments,
      witnessName: input.witnessName ?? undefined,
      witnessEmail: input.witnessEmail ?? undefined,
      updatedBy: actorId,
      updatedAt: now,
      ...(isAutoApproved ? { isAutoApproved: true } : {}),
    },
  });

  if (approval.isFinalApprover) {
    const formMeta = await tx.formSubmission.findUnique({
      where: { id: formId },
      select: { counterPartySignRequired: true },
    });
    const terminalStatus = resolveFormStatusAfterFinalApproval({
      counterPartySignRequired: formMeta?.counterPartySignRequired ?? false,
    });

    await tx.formSubmission.update({
      where: { id: formId },
      data: {
        status: terminalStatus,
        updatedBy: actorId,
        updatedAt: now,
      },
    });
    return {
      formStatus: terminalStatus,
      levelStatus: SUBMISSION_APPROVAL_STATUS.APPROVED,
      levelCompleted: true,
      message: `Final level approved; form ${terminalStatus}`,
    };
  }

  const openedNext = await openNextUpcomingLevel(tx, formId, actorId, now);

  return {
    formStatus: FORM_SUBMISSION_STATUS.PENDING,
    levelStatus: SUBMISSION_APPROVAL_STATUS.APPROVED,
    levelCompleted: true,
    message: openedNext
      ? 'Level approved; next level is now pending'
      : 'Level approved; no upcoming level found',
  };
}
