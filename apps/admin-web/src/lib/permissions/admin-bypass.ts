import type { ProfileAssignment } from '../profile/types.js';

const ADMIN_ROLE_CODES = new Set(['super_admin']);
const MONITORING_ROLE_CODES = new Set(['monitoring']);
const GUEST_ROLE_CODES = new Set(['guest']);

export function isAdminRole(
  assignments: readonly ProfileAssignment[] | null | undefined,
): boolean {
  if (!assignments?.length) return false;
  return assignments.some((a) => ADMIN_ROLE_CODES.has(a.roleCode));
}

export function isMonitoringRole(
  assignments: readonly ProfileAssignment[] | null | undefined,
): boolean {
  if (!assignments?.length) return false;
  if (isAdminRole(assignments)) return false;
  return assignments.some((a) => MONITORING_ROLE_CODES.has(a.roleCode));
}

export function isGuestRole(
  assignments: readonly ProfileAssignment[] | null | undefined,
): boolean {
  if (!assignments?.length) return false;
  if (isAdminRole(assignments)) return false;
  return assignments.some((a) => GUEST_ROLE_CODES.has(a.roleCode));
}
