import type { Prisma } from '@clm/client-database';
import type { RequestorManagerIds } from '@clm/workflow';
import {
  GROUP_APPROVAL_RESOLUTION,
  SUBMISSION_APPROVAL_STATUS,
} from '@clm/workflow';
import {
  actorIsRequestorManager,
  type ActorBucket,
} from '../form-detail/tab-access/tab-access.js';
import type {
  ApprovalForDelegation,
  DelegationContext,
} from './delegation.types.js';

type Tx = Prisma.TransactionClient | PrismaServiceLike;

type PrismaServiceLike = {
  userMapping: Prisma.TransactionClient['userMapping'];
  delegateUserMapping: Prisma.TransactionClient['delegateUserMapping'];
  submissionApprovalsSubset: Prisma.TransactionClient['submissionApprovalsSubset'];
};

/** UTC date-only for until-type delegate windows. */
export function delegationTodayUtc(): Date {
  return new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`);
}

export function isMappingDateActive(
  row: {
    delegateType: string;
    delegatesFrom: Date;
    delegatesTo: Date | null;
  },
  today: Date,
): boolean {
  if (row.delegateType === 'always') {
    return row.delegatesFrom <= today;
  }
  if (row.delegateType === 'until') {
    return (
      row.delegatesFrom <= today &&
      row.delegatesTo != null &&
      row.delegatesTo >= today
    );
  }
  return false;
}

/** Role holders or reporting managers for a pending approval row. */
export async function loadSlotOwnerIds(
  db: Tx,
  approval: Pick<
    ApprovalForDelegation,
    'roleId' | 'departmentId' | 'isReportingManager'
  >,
  requestorManagers: RequestorManagerIds | null | undefined,
): Promise<string[]> {
  if (approval.isReportingManager) {
    const ids: string[] = [];
    if (requestorManagers?.primaryManagerId) {
      ids.push(requestorManagers.primaryManagerId);
    }
    if (requestorManagers?.secondaryManagerId) {
      ids.push(requestorManagers.secondaryManagerId);
    }
    return ids;
  }

  if (!approval.roleId) {
    return [];
  }

  const rows = await db.userMapping.findMany({
    where: {
      roleId: approval.roleId,
      isActive: true,
      ...(approval.departmentId
        ? { departmentId: approval.departmentId }
        : {}),
    },
    select: { userId: true },
    distinct: ['userId'],
  });
  return rows.map((r) => r.userId);
}

/** Direct active delegates for slot owners (no chain). */
export async function loadDirectDelegatesForOwners(
  db: { delegateUserMapping: Prisma.TransactionClient['delegateUserMapping'] },
  ownerIds: string[],
  today: Date = delegationTodayUtc(),
): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  if (!ownerIds.length) return map;

  const rows = await db.delegateUserMapping.findMany({
    where: {
      userId: { in: ownerIds },
      isActive: true,
    },
    select: {
      userId: true,
      delegateUserId: true,
      delegateType: true,
      delegatesFrom: true,
      delegatesTo: true,
    },
  });

  for (const row of rows) {
    if (isMappingDateActive(row, today)) {
      map.set(row.userId, row.delegateUserId);
    }
  }
  return map;
}

function isGroupQuorumMode(groupResolution: string | null): boolean {
  return (
    groupResolution === GROUP_APPROVAL_RESOLUTION.EVERYONE ||
    groupResolution === GROUP_APPROVAL_RESOLUTION.MAJORITY
  );
}

/** Slot owners who already voted or started e-sign at this level. */
export async function loadActedSlotOwnerIds(
  db: Tx,
  input: {
    submissionId?: string | null;
    rfpSubmissionId?: string | null;
    workflowLevelId: string;
    groupApprovalResolution: string | null;
    parentUserId: string | null;
  },
): Promise<Set<string>> {
  const acted = new Set<string>();

  if (isGroupQuorumMode(input.groupApprovalResolution)) {
    const owner = input.rfpSubmissionId
      ? { rfpSubmissionId: input.rfpSubmissionId }
      : { submissionId: input.submissionId! };
    const subsetRows = await db.submissionApprovalsSubset.findMany({
      where: {
        ...owner,
        workflowLevelId: input.workflowLevelId,
        isActive: true,
        approvalStatus: {
          in: [
            SUBMISSION_APPROVAL_STATUS.APPROVED,
            SUBMISSION_APPROVAL_STATUS.ESIGN_INITIATED,
          ],
        },
      },
      select: { userId: true },
    });
    for (const row of subsetRows) {
      if (row.userId) acted.add(row.userId);
    }
    return acted;
  }

  if (input.parentUserId) {
    acted.add(input.parentUserId);
  }
  return acted;
}

/** Build delegation context for one pending approval level. */
export async function buildDelegationContext(
  db: Tx,
  input: {
    approval: ApprovalForDelegation;
    delegationEnabled: boolean;
    requestorManagers: RequestorManagerIds | null | undefined;
  },
): Promise<DelegationContext> {
  const { approval, delegationEnabled, requestorManagers } = input;

  const slotOwnerIds = await loadSlotOwnerIds(db, approval, requestorManagers);
  const delegateByOwner = delegationEnabled
    ? await loadDirectDelegatesForOwners(db, slotOwnerIds)
    : new Map<string, string>();
  const actedSlotOwnerIds =
    approval.workflowLevelId &&
    (approval.rfpSubmissionId || approval.submissionId)
      ? await loadActedSlotOwnerIds(db, {
          submissionId: approval.submissionId,
          rfpSubmissionId: approval.rfpSubmissionId,
          workflowLevelId: approval.workflowLevelId,
          groupApprovalResolution: approval.groupApprovalResolution,
          parentUserId: approval.userId,
        })
      : new Set<string>();

  return {
    delegationEnabled,
    slotOwnerIds,
    delegateByOwner,
    actedSlotOwnerIds,
  };
}

/** Slots the actor may act for (as owner or direct delegate). */
export function resolveActorSlots(
  ctx: DelegationContext,
  actor: Pick<ActorBucket, 'profileId'>,
): string[] {
  const slots: string[] = [];
  for (const ownerId of ctx.slotOwnerIds) {
    if (ownerId === actor.profileId) {
      slots.push(ownerId);
      continue;
    }
    if (
      ctx.delegationEnabled &&
      ctx.delegateByOwner.get(ownerId) === actor.profileId
    ) {
      slots.push(ownerId);
    }
  }
  return slots;
}

/** Pick slot for action — prefer owner acting for self. */
export function resolveSlotForAction(
  ctx: DelegationContext,
  actor: Pick<ActorBucket, 'profileId'>,
): { slotOwnerId: string; isDelegateActing: boolean } | null {
  const unacted = resolveActorSlots(ctx, actor).filter(
    (ownerId) => !ctx.actedSlotOwnerIds.has(ownerId),
  );
  if (!unacted.length) return null;

  if (unacted.includes(actor.profileId)) {
    return { slotOwnerId: actor.profileId, isDelegateActing: false };
  }

  const slotOwnerId = unacted[0]!;
  return { slotOwnerId, isDelegateActing: true };
}

/** True when actor holds the role/dept or is RM for this row (no delegate path). */
export function isDirectApproverForRow(
  approval: Pick<
    ApprovalForDelegation,
    'roleId' | 'departmentId' | 'isReportingManager'
  >,
  actor: Pick<ActorBucket, 'profileId' | 'roleIds' | 'departmentIds'>,
  requestorManagers: RequestorManagerIds | null | undefined,
): boolean {
  if (approval.isReportingManager) {
    return actorIsRequestorManager(actor, requestorManagers);
  }
  if (approval.roleId && actor.roleIds.includes(approval.roleId)) {
    if (!approval.departmentId) return true;
    return actor.departmentIds.includes(approval.departmentId);
  }
  return false;
}

/** True if actor is direct delegate for any slot owner on this level. */
export function isDirectDelegateForRow(
  ctx: DelegationContext,
  actorId: string,
): boolean {
  if (!ctx.delegationEnabled) return false;
  for (const delegateId of ctx.delegateByOwner.values()) {
    if (delegateId === actorId) return true;
  }
  return false;
}
