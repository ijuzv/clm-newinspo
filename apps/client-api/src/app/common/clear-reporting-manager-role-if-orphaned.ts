import type { Prisma } from '@clm/client-database';
import { PROFILE_REPORTING_MANAGER } from './constants.js';

type Tx = Prisma.TransactionClient;

/**
 * If no active user still has this person as primary/secondary manager,
 * deactivate their reporting_manager mapping on the general department.
 */
export async function clearReportingManagerRoleIfOrphaned(
  tx: Tx,
  input: {
    managerUserId: string;
    roleId?: string;
    departmentId?: string;
    actorId?: string | null;
    now?: Date;
  },
): Promise<boolean> {
  const now = input.now ?? new Date();
  const remaining = await tx.userProfile.count({
    where: {
      isActive: true,
      OR: [
        { primaryManagerId: input.managerUserId },
        { secondaryManagerId: input.managerUserId },
      ],
    },
  });
  if (remaining > 0) return false;

  let roleId = input.roleId;
  let departmentId = input.departmentId;
  if (!roleId) {
    const role = await tx.role.findFirst({
      where: { code: PROFILE_REPORTING_MANAGER.roleCode, isActive: true },
      select: { id: true },
    });
    if (!role) return false;
    roleId = role.id;
  }
  if (!departmentId) {
    const department = await tx.department.findFirst({
      where: {
        code: PROFILE_REPORTING_MANAGER.departmentCode,
        isActive: true,
      },
      select: { id: true },
    });
    if (!department) return false;
    departmentId = department.id;
  }

  await tx.userMapping.updateMany({
    where: {
      userId: input.managerUserId,
      roleId,
      departmentId,
      isActive: true,
    },
    data: {
      isActive: false,
      ...(input.actorId ? { updatedBy: input.actorId } : {}),
      updatedAt: now,
    },
  });

  return true;
}
