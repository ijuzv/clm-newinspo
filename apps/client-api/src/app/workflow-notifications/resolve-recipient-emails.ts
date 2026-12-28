import type { Prisma } from '@clm/client-database';
import type { RequestorManagerIds } from '@clm/workflow';
import { loadDirectDelegatesForOwners } from '../delegation/delegation.resolver.js';

type Db = {
  userMapping: Prisma.TransactionClient['userMapping'];
  userProfile: Prisma.TransactionClient['userProfile'];
  delegateUserMapping: Prisma.TransactionClient['delegateUserMapping'];
};

export type PendingApprovalForNotify = {
  roleId: string | null;
  departmentId: string | null;
  delegateUserId: string | null;
  isReportingManager: boolean;
  /** When true, also notify active direct delegates of slot owners. */
  delegationEnabled?: boolean;
};

/**
 * Slot owner profile ids for a pending approval row (no delegate expansion).
 * Used for delegate CC on escalation notifications.
 */
export async function resolveApproverOwnerProfileIds(
  db: Db,
  approval: PendingApprovalForNotify,
  requestorManagers: RequestorManagerIds | null,
): Promise<string[]> {
  const profileIds = new Set<string>();

  if (approval.delegateUserId) {
    profileIds.add(approval.delegateUserId);
  }

  if (approval.isReportingManager && requestorManagers) {
    if (requestorManagers.primaryManagerId) {
      profileIds.add(requestorManagers.primaryManagerId);
    }
    if (requestorManagers.secondaryManagerId) {
      profileIds.add(requestorManagers.secondaryManagerId);
    }
  }

  if (approval.roleId) {
    const mappings = await db.userMapping.findMany({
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
    for (const m of mappings) profileIds.add(m.userId);
  }

  return [...profileIds];
}

/**
 * Resolves distinct approver email addresses for a pending approval row
 * (role+dept mappings, delegate, reporting managers). Same audience as tab access.
 */
export async function resolveApproverEmails(
  db: Db,
  approval: PendingApprovalForNotify,
  requestorManagers: RequestorManagerIds | null,
): Promise<string[]> {
  const profileIds = new Set<string>();

  if (approval.delegateUserId) {
    profileIds.add(approval.delegateUserId);
  }

  if (approval.isReportingManager && requestorManagers) {
    if (requestorManagers.primaryManagerId) {
      profileIds.add(requestorManagers.primaryManagerId);
    }
    if (requestorManagers.secondaryManagerId) {
      profileIds.add(requestorManagers.secondaryManagerId);
    }
  }

  if (approval.roleId) {
    const mappings = await db.userMapping.findMany({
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
    for (const m of mappings) profileIds.add(m.userId);
  }

  if (approval.delegationEnabled && profileIds.size > 0) {
    const delegateByOwner = await loadDirectDelegatesForOwners(db, [
      ...profileIds,
    ]);
    for (const delegateId of delegateByOwner.values()) {
      profileIds.add(delegateId);
    }
  }

  if (profileIds.size === 0) {
    return [];
  }

  const profiles = await db.userProfile.findMany({
    where: { id: { in: [...profileIds] }, isActive: true },
    select: { email: true },
  });

  return uniqueEmails(profiles.map((p) => p.email));
}

export async function resolveProfileEmail(
  db: Db,
  profileId: string | null | undefined,
): Promise<string | null> {
  if (!profileId) return null;
  const profile = await db.userProfile.findFirst({
    where: { id: profileId, isActive: true },
    select: { email: true },
  });
  const email = profile?.email?.trim();
  return email || null;
}

export function uniqueEmails(
  emails: Array<string | null | undefined>,
): string[] {
  return [
    ...new Set(
      emails
        .map((e) => e?.trim())
        .filter((e): e is string => !!e && e.includes('@')),
    ),
  ];
}
