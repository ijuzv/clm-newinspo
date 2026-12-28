import type { ProfileAssignment } from '../profile/types.js';

/** Roles that bypass all permission checks (seed admin). */
const ADMIN_ROLE_CODES = new Set(['admin']);

export function isAdminRole(
  assignments: readonly ProfileAssignment[] | null | undefined,
): boolean {
  if (!assignments?.length) return false;
  return assignments.some((a) => ADMIN_ROLE_CODES.has(a.roleCode));
}
