export const ROLE_CODES = {
  ADMIN: 'admin',
  VENDOR: 'vendor',
  REPORTING_MANAGER: 'reporting_manager',
  DELEGATE_USER: 'delegate_user',
} as const;

/** Not shown in UM role catalogue, role dropdowns, or user role assignment. */
export const UM_HIDDEN_ROLE_CODES = [
  ROLE_CODES.ADMIN,
  ROLE_CODES.VENDOR,
  ROLE_CODES.REPORTING_MANAGER,
  ROLE_CODES.DELEGATE_USER,
] as const;

export function isUmHiddenRoleCode(code: string): boolean {
  return (UM_HIDDEN_ROLE_CODES as readonly string[]).includes(code);
}

/** Role dropdown omit-list. Workflow builders still need reporting_manager. */
export function roleDropdownExcludedCodes(
  scope?: string | null,
): readonly string[] {
  if (scope === 'workflow') {
    return UM_HIDDEN_ROLE_CODES.filter(
      (code) => code !== ROLE_CODES.REPORTING_MANAGER,
    );
  }
  return UM_HIDDEN_ROLE_CODES;
}

/** Default password assigned when an admin creates a user. */
export const DEFAULT_USER_PASSWORD = 'user@123' as const;

/** Default password for vendor users provisioned on organisation create. */
export const VENDOR_DEFAULT_PASSWORD = 'vendor123' as const;

/** Dept/role codes for the mapping granted when a profile sets a delegate. */
export const PROFILE_DELEGATION = {
  departmentCode: 'general',
  roleCode: ROLE_CODES.DELEGATE_USER,
} as const;

/** Dept/role codes for the mapping granted when a user is someone's reporting manager. */
export const PROFILE_REPORTING_MANAGER = {
  departmentCode: 'general',
  roleCode: ROLE_CODES.REPORTING_MANAGER,
} as const;

/** Department pickers omit system rows (`general`). Stored links still resolve. */
export const SELECTABLE_DEPARTMENT = { isSystemDepartment: false } as const;

export const DELEGATE_USER_TYPE = {
  ALWAYS: 'always',
  UNTIL: 'until',
} as const;

export type DelegateUserType =
  (typeof DELEGATE_USER_TYPE)[keyof typeof DELEGATE_USER_TYPE];

export function isDelegateUserType(value: unknown): value is DelegateUserType {
  return (
    value === DELEGATE_USER_TYPE.ALWAYS || value === DELEGATE_USER_TYPE.UNTIL
  );
}

/** Comment written on submission approvals when SLA auto-approve runs. */
export const SLA_AUTO_APPROVE_COMMENT = 'Auto-approved due to SLA';

/** Default comment when admin completeStep has no request comments. */
export const COMPLETE_STEP_COMMENT = 'Level completed by admin';
