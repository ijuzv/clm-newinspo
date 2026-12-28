import { canAll, canAny } from '../../lib/permissions/check.js';
import { isAdminRole } from '../../lib/permissions/admin-bypass.js';
import { PERMISSIONS } from '../../lib/permissions/constants.js';
import { CONTRACT_REPOSITORY_ROUTE_PERMISSIONS } from '../../lib/permissions/permission-registry.js';
import type { ProfileAssignment } from '../../lib/profile/types.js';

const RFP_CODES = [
  PERMISSIONS.VIEW_RFP_PAGE,
  PERMISSIONS.ADD_RFP_PAGE,
] as const;

const PROPOSAL_CODES = [PERMISSIONS.VIEW_PROPOSALS_PAGE] as const;

const EVALUATION_CODES = [
  PERMISSIONS.VIEW_RFP_PAGE,
  PERMISSIONS.ADD_RFP_PAGE,
  PERMISSIONS.VIEW_PROPOSALS_PAGE,
] as const;

const FORM_SUBMISSION_CODES = [PERMISSIONS.VIEW_CONTRACT_PAGE] as const;

/** Page permissions required to see each module-settings block. Admin is also required. */
export const MODULE_PREFIX_PERMISSIONS: Record<string, readonly string[]> = {
  rfp: RFP_CODES,
  proposals: PROPOSAL_CODES,
  evaluation: EVALUATION_CODES,
  formsubmissions: FORM_SUBMISSION_CODES,
  /** Contract repository page permission. */
  contracts: CONTRACT_REPOSITORY_ROUTE_PERMISSIONS,
};

export function canAccessConfigModule(
  assignments: readonly ProfileAssignment[] | null | undefined,
  permissions: readonly string[],
  moduleId: string,
): boolean {
  const codes = MODULE_PREFIX_PERMISSIONS[moduleId];
  if (!codes) return false;
  if (!isAdminRole(assignments)) return false;
  if (moduleId === 'contracts') {
    return canAny(permissions, codes);
  }
  return canAll(permissions, codes);
}

export function canAccessTriggersTab(
  assignments: readonly ProfileAssignment[] | null | undefined,
  permissions: readonly string[],
): boolean {
  return (
    isAdminRole(assignments) &&
    canAny(permissions, CONTRACT_REPOSITORY_ROUTE_PERMISSIONS)
  );
}

export function hasAnyModuleSettingsAccess(
  assignments: readonly ProfileAssignment[] | null | undefined,
  permissions: readonly string[],
): boolean {
  return Object.keys(MODULE_PREFIX_PERMISSIONS).some((moduleId) =>
    canAccessConfigModule(assignments, permissions, moduleId),
  );
}
