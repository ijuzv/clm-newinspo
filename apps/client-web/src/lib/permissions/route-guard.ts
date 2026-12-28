import { redirect } from '@tanstack/react-router';
import { useProfileStore } from '../profile/store.js';
import { canAny } from './check.js';
import type { PermissionCode } from './constants.js';
import { getFirstAllowedNavPath } from './nav-redirect.js';

/**
 * TanStack Router beforeLoad factory — redirects to first nav item when denied.
 * Pass one code, or several (any-of).
 * Fail-closed: parent protectedRoute must await profile load first.
 */
export function createPermissionBeforeLoad(
  codeOrCodes: PermissionCode | string | readonly (PermissionCode | string)[],
) {
  return () => {
    const { permissions, navigation, status } = useProfileStore.getState();

    if (status !== 'ready') {
      throw redirect({
        to: status === 'error' ? '/sign-in' : getFirstAllowedNavPath(navigation),
      });
    }

    const codes = Array.isArray(codeOrCodes) ? codeOrCodes : [codeOrCodes];
    if (canAny(permissions, codes)) return;

    throw redirect({
      to: getFirstAllowedNavPath(navigation),
    });
  };
}
