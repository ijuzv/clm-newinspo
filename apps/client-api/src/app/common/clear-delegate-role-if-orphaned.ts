import type { Prisma } from '@clm/client-database';
import { PROFILE_DELEGATION } from './constants.js';

type Tx = Prisma.TransactionClient;

/**
 * If the delegated user has no remaining active `delegateUserMapping` rows,
 * deactivate their matching role `userMappings`.
 */
export async function clearDelegateRoleIfOrphaned(
  tx: Tx,
  input: {
    delegateUserId: string;
    roleId?: string;
    actorId?: string | null;
    now?: Date;
  },
): Promise<boolean> {
  const now = input.now ?? new Date();
  const remaining = await tx.delegateUserMapping.count({
    where: { delegateUserId: input.delegateUserId, isActive: true },
  });
  if (remaining > 0) return false;

  let roleId = input.roleId;
  if (!roleId) {
    const role = await tx.role.findFirst({
      where: { code: PROFILE_DELEGATION.roleCode },
      select: { id: true },
    });
    if (!role) return false;
    roleId = role.id;
  }

  await tx.userMapping.updateMany({
    where: {
      userId: input.delegateUserId,
      roleId,
      isActive: true,
    },
    data: {
      isActive: false,
      ...(input.actorId ? { updatedBy: input.actorId } : {}),
      updatedAt: now,
    },
  });

  await tx.userProfile.update({
    where: { id: input.delegateUserId },
    data: {
      isDelegateUser: false,
      ...(input.actorId ? { updatedBy: input.actorId } : {}),
      updatedAt: now,
    },
  });

  return true;
}
