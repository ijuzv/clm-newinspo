import type { ReactNode } from 'react';
import type { PermissionCode } from './constants.js';
import { usePermissions } from './use-permission.js';

type PermissionGateProps = {
  permission?: PermissionCode | string;
  any?: readonly (PermissionCode | string)[];
  all?: readonly (PermissionCode | string)[];
  fallback?: ReactNode;
  children: ReactNode;
};

/**
 * Conditionally render children when the current user has the required permission(s).
 */
export function PermissionGate({
  permission,
  any: anyCodes,
  all: allCodes,
  fallback = null,
  children,
}: PermissionGateProps) {
  const { can, canAny, canAll } = usePermissions();

  let allowed = true;
  if (permission) allowed = can(permission);
  if (anyCodes?.length) allowed = allowed && canAny(anyCodes);
  if (allCodes?.length) allowed = allowed && canAll(allCodes);

  if (!allowed) return <>{fallback}</>;
  return <>{children}</>;
}
