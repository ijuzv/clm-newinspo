import { AdminPrismaService } from '@clm/admin-database';

export type RoleEmailRow = {
  email: string;
  userActive: boolean;
  roleActive: boolean;
  mappingActive: boolean;
  effectiveFrom: Date;
  effectiveTo: Date | null;
};

function utcDay(value: Date): number {
  return Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate());
}

/** Active role, mapping, and profile, inside the mapping's effective window. */
export function selectActiveRoleEmails(
  rows: RoleEmailRow[],
  today: Date,
): string[] {
  const day = utcDay(today);
  const emails = rows
    .filter((row) => {
      if (!row.userActive || !row.roleActive || !row.mappingActive) return false;
      if (utcDay(row.effectiveFrom) > day) return false;
      if (row.effectiveTo && utcDay(row.effectiveTo) < day) return false;
      return Boolean(row.email.trim());
    })
    .map((row) => row.email.trim().toLowerCase());
  return [...new Set(emails)];
}

export async function emailsForRole(
  db: AdminPrismaService,
  roleCode: string,
  today = new Date(),
): Promise<string[]> {
  const mappings = await db.userMapping.findMany({
    where: { role: { code: roleCode } },
    include: {
      user: { select: { email: true, isActive: true } },
      role: { select: { isActive: true } },
    },
  });
  return selectActiveRoleEmails(
    mappings.map((row) => ({
      email: row.user.email,
      userActive: row.user.isActive,
      roleActive: row.role.isActive,
      mappingActive: row.isActive,
      effectiveFrom: row.effectiveFrom,
      effectiveTo: row.effectiveTo,
    })),
    today,
  );
}
