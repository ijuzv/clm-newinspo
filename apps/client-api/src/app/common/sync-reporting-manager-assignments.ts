import type { Prisma } from '@clm/client-database';
import { PROFILE_REPORTING_MANAGER } from './constants.js';
import { clearReportingManagerRoleIfOrphaned } from './clear-reporting-manager-role-if-orphaned.js';

type Tx = Prisma.TransactionClient;

/**
 * Grant reporting_manager + general mappings for newly assigned managers;
 * orphan-clear mappings when managers are removed.
 */
export async function syncReportingManagerAssignments(
  tx: Tx,
  input: {
    actorId: string;
    previousPrimaryId: string | null;
    previousSecondaryId: string | null;
    nextPrimaryId: string | null;
    nextSecondaryId: string | null;
  },
): Promise<void> {
  const now = new Date();
  const [department, role] = await Promise.all([
    tx.department.findFirst({
      where: {
        code: PROFILE_REPORTING_MANAGER.departmentCode,
        isActive: true,
      },
      select: { id: true },
    }),
    tx.role.findFirst({
      where: {
        code: PROFILE_REPORTING_MANAGER.roleCode,
        isActive: true,
      },
      select: { id: true },
    }),
  ]);
  if (!department || !role) return;

  const previous = uniqueIds([
    input.previousPrimaryId,
    input.previousSecondaryId,
  ]);
  const next = uniqueIds([input.nextPrimaryId, input.nextSecondaryId]);

  for (const managerId of next) {
    await ensureReportingManagerMapping(tx, {
      managerId,
      departmentId: department.id,
      roleId: role.id,
      actorId: input.actorId,
      now,
    });
  }

  for (const managerId of previous) {
    if (next.has(managerId)) continue;
    await clearReportingManagerRoleIfOrphaned(tx, {
      managerUserId: managerId,
      roleId: role.id,
      departmentId: department.id,
      actorId: input.actorId,
      now,
    });
  }
}

function uniqueIds(ids: Array<string | null | undefined>): Set<string> {
  const out = new Set<string>();
  for (const id of ids) {
    if (id) out.add(id);
  }
  return out;
}

async function ensureReportingManagerMapping(
  tx: Tx,
  input: {
    managerId: string;
    departmentId: string;
    roleId: string;
    actorId: string;
    now: Date;
  },
): Promise<void> {
  const existing = await tx.userMapping.findFirst({
    where: {
      userId: input.managerId,
      departmentId: input.departmentId,
      roleId: input.roleId,
    },
    orderBy: { updatedAt: 'desc' },
  });
  if (existing) {
    if (!existing.isActive) {
      await tx.userMapping.update({
        where: { id: existing.id },
        data: {
          isActive: true,
          effectiveTo: null,
          updatedBy: input.actorId,
          updatedAt: input.now,
        },
      });
    }
    return;
  }
  await tx.userMapping.create({
    data: {
      userId: input.managerId,
      departmentId: input.departmentId,
      roleId: input.roleId,
      isActive: true,
      createdBy: input.actorId,
      updatedBy: input.actorId,
      updatedAt: input.now,
    },
  });
}
