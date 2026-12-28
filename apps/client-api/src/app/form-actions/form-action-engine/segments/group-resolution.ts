import { ConflictException } from '@nestjs/common';
import {
  GROUP_APPROVAL_RESOLUTION,
  SUBMISSION_APPROVAL_STATUS,
  type GroupApprovalResolution,
} from '@clm/workflow';
import type { Prisma } from '@clm/client-database';

type Tx = Prisma.TransactionClient;

/** Contract vs RFP owner key for subset rows — never both. */
type SubsetOwnerKey =
  | { submissionId: string; rfpSubmissionId?: null }
  | { submissionId?: null; rfpSubmissionId: string };

function subsetOwnerWhere(input: {
  submissionId?: string | null;
  rfpSubmissionId?: string | null;
}): SubsetOwnerKey {
  if (input.rfpSubmissionId) {
    return { rfpSubmissionId: input.rfpSubmissionId };
  }
  if (!input.submissionId) {
    throw new ConflictException('Subset owner requires submissionId or rfpSubmissionId');
  }
  return { submissionId: input.submissionId };
}

/**
 * Group approval resolution for a pending level.
 * V47 dropped uq_submission_approval_subset — everyone/majority store one row per slot owner userId.
 */
/** Strict majority: more than half → floor(n/2)+1 */
export function majorityThreshold(eligibleCount: number): number {
  if (eligibleCount <= 0) return 1;
  return Math.floor(eligibleCount / 2) + 1;
}

/** Role holders (or 1 for RM-less edge) — delegates share slots, not extra votes. */
export async function countEligibleApprovers(
  tx: Tx,
  input: {
    roleId: string | null;
    departmentId: string | null;
  },
): Promise<number> {
  if (!input.roleId) {
    return 1;
  }
  const rows = await tx.userMapping.findMany({
    where: {
      roleId: input.roleId,
      isActive: true,
      ...(input.departmentId ? { departmentId: input.departmentId } : {}),
    },
    select: { userId: true },
    distinct: ['userId'],
  });
  return Math.max(rows.length, 1);
}

/** RM levels: primary + secondary manager slots. */
export function countReportingManagerSlots(
  managers: { primaryManagerId: string | null; secondaryManagerId: string | null },
): number {
  let n = 0;
  if (managers.primaryManagerId) n += 1;
  if (managers.secondaryManagerId) n += 1;
  return Math.max(n, 1);
}

export async function countApprovedSubsetVotes(
  tx: Tx,
  input: {
    submissionId?: string | null;
    rfpSubmissionId?: string | null;
    workflowLevelId: string;
  },
): Promise<number> {
  const owner = subsetOwnerWhere(input);
  return tx.submissionApprovalsSubset.count({
    where: {
      ...owner,
      workflowLevelId: input.workflowLevelId,
      isActive: true,
      approvalStatus: SUBMISSION_APPROVAL_STATUS.APPROVED,
    },
  });
}

/** Everyone / majority — per-slot votes live in submissionApprovalsSubset.userId = owner. */
export function isGroupQuorumMode(groupResolution: string | null): boolean {
  return (
    groupResolution === GROUP_APPROVAL_RESOLUTION.EVERYONE ||
    groupResolution === GROUP_APPROVAL_RESOLUTION.MAJORITY
  );
}

/** True when this slot owner already recorded a vote or started e-sign. */
export async function hasSlotSubsetVote(
  tx: Tx,
  input: {
    submissionId?: string | null;
    rfpSubmissionId?: string | null;
    workflowLevelId: string;
    slotOwnerId: string;
  },
): Promise<boolean> {
  const owner = subsetOwnerWhere(input);
  const row = await tx.submissionApprovalsSubset.findFirst({
    where: {
      ...owner,
      workflowLevelId: input.workflowLevelId,
      userId: input.slotOwnerId,
      isActive: true,
      approvalStatus: {
        in: [
          SUBMISSION_APPROVAL_STATUS.APPROVED,
          SUBMISSION_APPROVAL_STATUS.ESIGN_INITIATED,
        ],
      },
    },
    select: { id: true },
  });
  return row != null;
}

/** @deprecated Use hasSlotSubsetVote — kept for call sites migrating to slot owners. */
export async function hasActorSubsetVote(
  tx: Tx,
  input: {
    submissionId?: string | null;
    rfpSubmissionId?: string | null;
    workflowLevelId: string;
    userId: string;
  },
): Promise<boolean> {
  return hasSlotSubsetVote(tx, {
    submissionId: input.submissionId,
    rfpSubmissionId: input.rfpSubmissionId,
    workflowLevelId: input.workflowLevelId,
    slotOwnerId: input.userId,
  });
}

/**
 * Group + e-sign: another slot is mid-sign (subset esign-initiated).
 * ponytail: one open e-sign per level — serial, not concurrent.
 */
export async function hasPeerSubsetEsignInProgress(
  tx: Tx,
  input: {
    submissionId?: string | null;
    rfpSubmissionId?: string | null;
    workflowLevelId: string;
    /** Slot owner ids the actor may act for — exclude from peer block. */
    actorSlotOwnerIds: string[];
  },
): Promise<boolean> {
  const owner = subsetOwnerWhere(input);
  const row = await tx.submissionApprovalsSubset.findFirst({
    where: {
      ...owner,
      workflowLevelId: input.workflowLevelId,
      isActive: true,
      userId: { notIn: input.actorSlotOwnerIds.length ? input.actorSlotOwnerIds : ['__none__'] },
      approvalStatus: SUBMISSION_APPROVAL_STATUS.ESIGN_INITIATED,
    },
    select: { id: true },
  });
  return row != null;
}

/**
 * Record this slot's approve vote in subset (everyone / majority).
 * subset.userId = slotOwnerId (not delegate actor).
 * Contract: submissionId set, rfpSubmissionId null.
 * RFP: rfpSubmissionId set, submissionId null.
 */
export async function recordSubsetApproveVote(
  tx: Tx,
  input: {
    submissionId?: string | null;
    rfpSubmissionId?: string | null;
    workflowLevelId: string;
    slotOwnerId: string;
    actorId: string;
    roleId: string | null;
    departmentId: string | null;
    comments: string | null;
    groupMode: GroupApprovalResolution;
    eligibleCount: number;
    witnessName?: string | null;
    witnessEmail?: string | null;
    esignPending?: boolean;
    /** Delegate actor when acting on behalf of slot owner; null when owner acts directly. */
    delegateUserId: string | null;
  },
): Promise<{
  levelComplete: boolean;
  approvedVotes: number;
  required: number;
  subsetId: string;
}> {
  const owner = subsetOwnerWhere(input);
  const existingForSlot = await tx.submissionApprovalsSubset.findFirst({
    where: {
      ...owner,
      workflowLevelId: input.workflowLevelId,
      userId: input.slotOwnerId,
      isActive: true,
    },
  });

  if (
    existingForSlot &&
    (existingForSlot.approvalStatus === SUBMISSION_APPROVAL_STATUS.APPROVED ||
      existingForSlot.approvalStatus ===
        SUBMISSION_APPROVAL_STATUS.ESIGN_INITIATED)
  ) {
    throw new ConflictException('This approval slot has already been filled');
  }

  if (input.esignPending) {
    const peerSigning = await hasPeerSubsetEsignInProgress(tx, {
      submissionId: input.submissionId,
      rfpSubmissionId: input.rfpSubmissionId,
      workflowLevelId: input.workflowLevelId,
      actorSlotOwnerIds: [input.slotOwnerId],
    });
    if (peerSigning) {
      throw new ConflictException(
        'Another approver is completing e-sign for this level; try again shortly',
      );
    }
  }

  const voteStatus = input.esignPending
    ? SUBMISSION_APPROVAL_STATUS.ESIGN_INITIATED
    : SUBMISSION_APPROVAL_STATUS.APPROVED;

  const now = new Date();
  let subsetId: string;
  if (existingForSlot) {
    await tx.submissionApprovalsSubset.update({
      where: { id: existingForSlot.id },
      data: {
        approvalStatus: voteStatus,
        actionAt: input.esignPending ? null : now,
        comments: input.comments,
        userId: input.slotOwnerId,
        roleId: input.roleId,
        departmentId: input.departmentId,
        witnessName: input.witnessName ?? undefined,
        witnessEmail: input.witnessEmail ?? undefined,
        delegateUserId: input.delegateUserId,
        updatedBy: input.actorId,
        updatedAt: now,
      },
    });
    subsetId = existingForSlot.id;
  } else {
    const created = await tx.submissionApprovalsSubset.create({
      data: {
        ...(input.rfpSubmissionId
          ? { rfpSubmissionId: input.rfpSubmissionId, submissionId: null }
          : { submissionId: input.submissionId! }),
        workflowLevelId: input.workflowLevelId,
        userId: input.slotOwnerId,
        roleId: input.roleId,
        departmentId: input.departmentId,
        approvalStatus: voteStatus,
        actionAt: input.esignPending ? null : now,
        comments: input.comments,
        witnessName: input.witnessName ?? undefined,
        witnessEmail: input.witnessEmail ?? undefined,
        delegateUserId: input.delegateUserId,
        createdBy: input.actorId,
        updatedBy: input.actorId,
      },
      select: { id: true },
    });
    subsetId = created.id;
  }

  let required = 1;
  if (input.groupMode === GROUP_APPROVAL_RESOLUTION.EVERYONE) {
    required = input.eligibleCount;
  } else if (input.groupMode === GROUP_APPROVAL_RESOLUTION.MAJORITY) {
    required = majorityThreshold(input.eligibleCount);
  }

  const approvedVotes = await countApprovedSubsetVotes(tx, {
    submissionId: input.submissionId,
    rfpSubmissionId: input.rfpSubmissionId,
    workflowLevelId: input.workflowLevelId,
  });

  if (input.esignPending) {
    return {
      levelComplete: false,
      approvedVotes,
      required,
      subsetId,
    };
  }

  return {
    levelComplete: approvedVotes >= required,
    approvedVotes,
    required,
    subsetId,
  };
}
