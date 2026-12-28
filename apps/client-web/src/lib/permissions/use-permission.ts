import { useMemo } from 'react';
import { useProfileStore } from '../profile/store.js';
import { isAdminRole } from './admin-bypass.js';
import { can, canAll, canAny } from './check.js';
import type { PermissionCode } from './constants.js';

export function usePermissions() {
  const permissions = useProfileStore((s) => s.permissions);
  const assignments = useProfileStore((s) => s.assignments);
  const navigation = useProfileStore((s) => s.navigation);
  const isAdmin = useMemo(() => isAdminRole(assignments), [assignments]);

  return useMemo(
    () => ({
      permissions,
      navigation,
      isAdmin,
      can: (code: PermissionCode | string) => can(permissions, code),
      canAny: (codes: readonly (PermissionCode | string)[]) =>
        canAny(permissions, codes),
      canAll: (codes: readonly (PermissionCode | string)[]) =>
        canAll(permissions, codes),
    }),
    [permissions, navigation, isAdmin],
  );
}

export function usePermission(
  codeOrCodes: PermissionCode | string | readonly (PermissionCode | string)[],
  mode: 'any' | 'all' = 'any',
): boolean {
  const { can, canAny, canAll } = usePermissions();
  if (Array.isArray(codeOrCodes)) {
    return mode === 'all' ? canAll(codeOrCodes) : canAny(codeOrCodes);
  }
  return can(codeOrCodes as PermissionCode | string);
}
