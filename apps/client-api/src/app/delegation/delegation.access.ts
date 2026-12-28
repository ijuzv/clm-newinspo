import type { Prisma } from '@clm/client-database';
import {
  SUBMISSION_APPROVAL_STATUS,
} from '@clm/workflow';
import {
  delegationTodayUtc,
  isDirectApproverForRow,
  isDirectDelegateForRow,
  isMappingDateActive,
  resolveActorSlots,
  resolveSlotForAction,
} from './delegation.resolver.js';
import {
  isApprovalInActorBucket,
  type ApprovalRowForAccess,
  type ActorBucket,
} from '../form-detail/tab-access/tab-access.js';
import type {
  DelegationAccessInput,
  DelegationAccessResult,
  DelegationContext,
} from './delegation.types.js';
import type { RequestorManagerIds } from '@clm/workflow';
import { ROLE_CODES } from '../common/constants.js';

export type AdminDelegatorBucket = {
  profileId: string;
  roleIds: string[];
  departmentIds: string[];
};

type DelegationDb = {
  delegateUserMapping: Prisma.TransactionClient['delegateUserMapping'];
  userMapping: Prisma.TransactionClient['userMapping'];
};

/** Active delegate mappings where the owner has the admin role. */
export async function loadAdminDelegatorBuckets(
  db: DelegationDb,
  delegateProfileId: string,
): Promise<AdminDelegatorBucket[]> {
  const today = delegationTodayUtc();
  const mappings = await db.delegateUserMapping.findMany({
    where: {
      delegateUserId: delegateProfileId,
      isActive: true,
    },
    select: {
      userId: true,
      delegateType: true,
      delegatesFrom: true,
      delegatesTo: true,
    },
  });

  const activeOwnerIds = [
    ...new Set(
      mappings
        .filter((row) => isMappingDateActive(row, today))
        .map((row) => row.userId),
    ),
  ];
  if (!activeOwnerIds.length) return [];

  const adminMappings = await db.userMapping.findMany({
    where: {
      userId: { in: activeOwnerIds },
      isActive: true,
      role: { code: ROLE_CODES.ADMIN, isActive: true },
    },
    select: { userId: true, roleId: true, departmentId: true },
  });

  const byUser = new Map<string, AdminDelegatorBucket>();
  for (const row of adminMappings) {
    let bucket = byUser.get(row.userId);
    if (!bucket) {
      bucket = { profileId: row.userId, roleIds: [], departmentIds: [] };
      byUser.set(row.userId, bucket);
    }
    if (!bucket.roleIds.includes(row.roleId)) {
      bucket.roleIds.push(row.roleId);
    }
    if (!bucket.departmentIds.includes(row.departmentId)) {
      bucket.departmentIds.push(row.departmentId);
    }
  }
  return [...byUser.values()];
}

export function findLowestPendingApprovalRow<
  T extends { approvalStatus: string; levelOrder: number | null },
>(rows: T[]): T | undefined {
  return rows
    .filter((r) => r.approvalStatus === SUBMISSION_APPROVAL_STATUS.PENDING)
    .sort((a, b) => (a.levelOrder ?? 0) - (b.levelOrder ?? 0))[0];
}

export function isAnyAdminInBucketForPending(input: {
  approval: ApprovalRowForAccess & {
    submissionId?: string;
    workflowLevelId?: string;
    groupApprovalResolution?: string | null;
  };
  adminBuckets: AdminDelegatorBucket[];
  requestorManagers?: RequestorManagerIds | null;
  delegationEnabled: boolean;
  ctx: DelegationContext | null;
}): boolean {
  if (!input.adminBuckets.length) return false;
  return input.adminBuckets.some((admin) =>
    isPendingApprovalInActorBucket({
      approval: input.approval,
      actor: {
        profileId: admin.profileId,
        isAdmin: true,
        roleIds: admin.roleIds,
        departmentIds: admin.departmentIds,
      },
      requestorManagers: input.requestorManagers,
      delegationEnabled: input.delegationEnabled,
      ctx: input.ctx,
    }),
  );
}

/** MY_APPROVALS tab bypass for admin's delegate on pending forms. */
export function isDelegateAdminTabBypass(input: {
  hasDelegateUserRole: boolean;
  adminDelegatorIds: string[];
}): boolean {
  return (
    input.hasDelegateUserRole && input.adminDelegatorIds.length > 0
  );
}

export function resolveCompleteStepAllowed(input: {
  isAdmin: boolean;
  hasDelegateUserRole: boolean;
  adminDelegatorIds: string[];
}): boolean {
  if (input.isAdmin) return true;
  return (
    input.hasDelegateUserRole && input.adminDelegatorIds.length > 0
  );
}

export function computeCompleteStepAccess(input: {
  isAdmin: boolean;
  hasDelegateUserRole: boolean;
  adminDelegatorIds: string[];
  adminBuckets: AdminDelegatorBucket[];
  currentPending:
    | (ApprovalRowForAccess & {
        delegationEnabled?: boolean;
        submissionId?: string;
        workflowLevelId?: string;
        groupApprovalResolution?: string | null;
      })
    | undefined;
  delegateActor: ActorBucket & { hasDelegateUserRole?: boolean };
  requestorManagers?: RequestorManagerIds | null;
  ctxByApprovalId: Map<string, DelegationContext>;
}): {
  adminInBucket: boolean;
  delegateInBucket: boolean;
  completeStepAllowed: boolean;
  delegateAdminTabBypass: boolean;
} {
  if (!input.currentPending) {
    return {
      adminInBucket: false,
      delegateInBucket: false,
      completeStepAllowed: resolveCompleteStepAllowed({
        isAdmin: input.isAdmin,
        hasDelegateUserRole: input.hasDelegateUserRole,
        adminDelegatorIds: input.adminDelegatorIds,
      }),
      delegateAdminTabBypass: isDelegateAdminTabBypass({
        hasDelegateUserRole: input.hasDelegateUserRole,
        adminDelegatorIds: input.adminDelegatorIds,
      }),
    };
  }

  const delegationEnabled = input.currentPending.delegationEnabled ?? false;
  const ctx = delegationEnabled
    ? (input.ctxByApprovalId.get(input.currentPending.id) ?? null)
    : null;
  const delegateInBucket = isPendingApprovalInActorBucket({
    approval: input.currentPending,
    actor: input.delegateActor,
    requestorManagers: input.requestorManagers,
    delegationEnabled,
    ctx,
  });
  const adminInBucket = isAnyAdminInBucketForPending({
    approval: input.currentPending,
    adminBuckets: input.adminBuckets,
    requestorManagers: input.requestorManagers,
    delegationEnabled,
    ctx,
  });
  const completeStepAllowed = resolveCompleteStepAllowed({
    isAdmin: input.isAdmin,
    hasDelegateUserRole: input.hasDelegateUserRole,
    adminDelegatorIds: input.adminDelegatorIds,
  });
  const delegateAdminTabBypass = isDelegateAdminTabBypass({
    hasDelegateUserRole: input.hasDelegateUserRole,
    adminDelegatorIds: input.adminDelegatorIds,
  });

  return {
    adminInBucket,
    delegateInBucket,
    completeStepAllowed,
    delegateAdminTabBypass,
  };
}

/**
 * Shared access check for form-detail (button flags) and form-actions (403 gate).
 * When delegation is disabled, falls through to legacy isApprovalInActorBucket.
 */
export function resolveDelegationAccess(
  input: DelegationAccessInput,
): DelegationAccessResult {
  const {
    approval,
    actor,
    requestorManagers,
    delegationEnabled,
    ctx,
    groupPeerEsignInProgress = false,
  } = input;

  if (approval.approvalStatus !== SUBMISSION_APPROVAL_STATUS.PENDING) {
    return {
      inBucket: false,
      canAct: false,
      slotOwnerId: null,
      isDelegateActing: false,
    };
  }

  if (!delegationEnabled || !ctx) {
    const row: ApprovalRowForAccess = {
      id: approval.id,
      roleId: approval.roleId,
      userId: approval.userId,
      delegateUserId: null,
      departmentId: approval.departmentId,
      approvalStatus: approval.approvalStatus,
      isReportingManager: approval.isReportingManager,
      esignEnabled: false,
      esignInitiatedAt: null,
      esignCompletedAt: null,
    };
    const inBucket = isApprovalInActorBucket(
      row,
      {
        ...actor,
        isAdmin: Boolean(actor.isAdmin),
      },
      requestorManagers,
    );
    return {
      inBucket,
      canAct: inBucket,
      slotOwnerId: inBucket ? actor.profileId : null,
      isDelegateActing: false,
    };
  }

  const directApprover = isDirectApproverForRow(
    approval,
    actor,
    requestorManagers,
  );
  const directDelegate = isDirectDelegateForRow(ctx, actor.profileId);
  const inBucket = directApprover || directDelegate;

  if (!inBucket) {
    return {
      inBucket: false,
      canAct: false,
      slotOwnerId: null,
      isDelegateActing: false,
    };
  }

  const slot = resolveSlotForAction(ctx, actor);
  if (!slot) {
    return {
      inBucket: true,
      canAct: false,
      slotOwnerId: null,
      isDelegateActing: false,
    };
  }

  if (slot.isDelegateActing && !actor.hasDelegateUserRole) {
    return {
      inBucket: true,
      canAct: false,
      slotOwnerId: slot.slotOwnerId,
      isDelegateActing: true,
    };
  }

  if (groupPeerEsignInProgress) {
    return {
      inBucket: true,
      canAct: false,
      slotOwnerId: slot.slotOwnerId,
      isDelegateActing: slot.isDelegateActing,
    };
  }

  return {
    inBucket: true,
    canAct: true,
    slotOwnerId: slot.slotOwnerId,
    isDelegateActing: slot.isDelegateActing,
  };
}

/**
 * UI/action override: admin not in the pending bucket may still act
 * (same rule as shouldAdminBypassGroupQuorum). In-bucket admins keep slot canAct.
 */
export function effectiveDelegationCanAct(
  access: Pick<DelegationAccessResult, 'canAct' | 'inBucket'>,
  isAdmin: boolean,
): boolean {
  return access.canAct || (isAdmin && !access.inBucket);
}

/** Pending approval in actor queue — sync path when ctx preloaded. */
export function isPendingApprovalInActorBucket(input: {
  approval: ApprovalRowForAccess & {
    submissionId?: string;
    workflowLevelId?: string;
    groupApprovalResolution?: string | null;
  };
  actor: ActorBucket & { hasDelegateUserRole?: boolean };
  requestorManagers?: RequestorManagerIds | null;
  delegationEnabled: boolean;
  ctx: DelegationContext | null;
}): boolean {
  const { approval, actor, requestorManagers, delegationEnabled, ctx } = input;

  if (approval.approvalStatus !== SUBMISSION_APPROVAL_STATUS.PENDING) {
    return false;
  }

  if (!delegationEnabled || !ctx) {
    return isApprovalInActorBucket(approval, actor, requestorManagers);
  }

  return (
    isDirectApproverForRow(approval, actor, requestorManagers) ||
    isDirectDelegateForRow(ctx, actor.profileId)
  );
}

export function findPendingApprovalForActorWithDelegation(
  rows: Array<
    ApprovalRowForAccess & {
      submissionId?: string;
      workflowLevelId?: string;
      groupApprovalResolution?: string | null;
      delegationEnabled?: boolean;
    }
  >,
  actor: ActorBucket & { hasDelegateUserRole?: boolean },
  requestorManagers: RequestorManagerIds | null | undefined,
  ctxByApprovalId: Map<string, DelegationContext>,
): (ApprovalRowForAccess & { delegationEnabled?: boolean }) | undefined {
  return rows.find((r) => {
    if (r.approvalStatus !== SUBMISSION_APPROVAL_STATUS.PENDING) return false;
    const delegationEnabled = r.delegationEnabled ?? false;
    const ctx = delegationEnabled ? (ctxByApprovalId.get(r.id) ?? null) : null;
    return isPendingApprovalInActorBucket({
      approval: r,
      actor,
      requestorManagers,
      delegationEnabled,
      ctx,
    });
  });
}

/** True when actor has no remaining unacted slots on a group level. */
export function hasActorExhaustedDelegationSlots(
  ctx: DelegationContext,
  actor: Pick<ActorBucket, 'profileId'>,
): boolean {
  const slots = resolveActorSlots(ctx, actor);
  if (!slots.length) return true;
  return slots.every((ownerId) => ctx.actedSlotOwnerIds.has(ownerId));
}
