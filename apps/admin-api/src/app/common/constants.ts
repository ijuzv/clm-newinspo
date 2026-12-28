export const ROLE_CODES = {
  SUPER_ADMIN: 'super_admin',
  DEVOPS: 'devops',
  MONITORING: 'monitoring',
  GUEST: 'guest',
} as const;

export const DEFAULT_USER_PASSWORD = 'user123' as const;
export const GUEST_USER_PASSWORD = 'tenant123' as const;
