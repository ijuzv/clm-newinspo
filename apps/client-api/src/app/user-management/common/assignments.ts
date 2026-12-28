/**
 * Request shape for assigning one or more roles in a department.
 */
export type AssignmentInput = {
  departmentId: string;
  roleIds: string[];
  effectiveFrom?: string;
  effectiveTo?: string | null;
};

/**
 * Grouped assignment response shape.
 */
export type AssignmentGroup = {
  departmentId: string;
  departmentName: string;
  roles: { id: string; name: string }[];
  effectiveFrom: string;
  effectiveTo: string | null;
};

/**
 * Expand grouped assignments into flat mapping rows.
 *
 * @param userId User profile identifier.
 * @param assignments Grouped assignment payload.
 * @returns Flat mapping rows for persistence.
 * @throws {Error} DUPLICATE_ASSIGNMENT when duplicate keys are detected.
 */
export function expandAssignments(
  userId: string,
  assignments: AssignmentInput[],
) {
  const rows: {
    userId: string;
    departmentId: string;
    roleId: string;
    effectiveFrom: Date;
    effectiveTo: Date | null;
  }[] = [];
  const seen = new Set<string>();
  for (const a of assignments) {
    for (const roleId of a.roleIds) {
      const effectiveFrom =
        a.effectiveFrom ?? new Date().toISOString().slice(0, 10);
      const key = `${a.departmentId}:${roleId}:${effectiveFrom}`;
      if (seen.has(key)) {
        throw new Error('DUPLICATE_ASSIGNMENT');
      }
      seen.add(key);
      rows.push({
        userId,
        departmentId: a.departmentId,
        roleId,
        effectiveFrom: new Date(effectiveFrom),
        effectiveTo: a.effectiveTo ? new Date(a.effectiveTo) : null,
      });
    }
  }
  return rows;
}

/**
 * Group flat mapping rows into department-level assignment objects.
 *
 * @param rows Flat assignment rows joined with department and role names.
 * @returns Grouped assignments for API responses.
 */
export function groupAssignments(
  rows: {
    departmentId: string;
    departmentName: string;
    roleId: string;
    roleName: string;
    effectiveFrom: Date;
    effectiveTo: Date | null;
  }[],
): AssignmentGroup[] {
  const map = new Map<string, AssignmentGroup>();
  for (const r of rows) {
    const dateKey = r.effectiveFrom.toISOString().slice(0, 10);
    const key = `${r.departmentId}:${dateKey}`;
    let g = map.get(key);
    if (!g) {
      g = {
        departmentId: r.departmentId,
        departmentName: r.departmentName,
        roles: [],
        effectiveFrom: dateKey,
        effectiveTo: r.effectiveTo
          ? r.effectiveTo.toISOString().slice(0, 10)
          : null,
      };
      map.set(key, g);
    }
    if (!g.roles.some((x) => x.id === r.roleId)) {
      g.roles.push({ id: r.roleId, name: r.roleName });
    }
  }
  return [...map.values()];
}
