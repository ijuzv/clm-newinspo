import { redirect } from '@tanstack/react-router';
import { can } from './check.js';
import { isAdminRole, isGuestRole } from './admin-bypass.js';
import type { PermissionCode } from './constants.js';
import { getProfileState } from '../profile/store.js';
import type { ProfileNavFeature } from '../profile/types.js';

export function getFirstAllowedNavPath(
  navigation: ProfileNavFeature[],
): string {
  for (const feature of navigation) {
    for (const mod of feature.modules) {
      if (mod.pageUrl) return mod.pageUrl;
    }
  }
  return '/sign-in';
}

/** Fail-closed when ACL is unknown; parent protectedRoute awaits loadProfile. */
function assertProfileReady(): ReturnType<typeof getProfileState> {
  const state = getProfileState();
  if (state.status === 'error') return state;
  if (state.status !== 'ready') {
    throw redirect({
      to: getFirstAllowedNavPath(state.navigation),
    });
  }
  return state;
}

/** Guests use Tenant Workspace — bounce staff tenant routes there. */
export function redirectGuestToWorkspace() {
  const { status, assignments, navigation } = assertProfileReady();
  if (status === 'error') return;
  if (!isGuestRole(assignments)) return;
  throw redirect({ to: getFirstAllowedNavPath(navigation) });
}

/** Tenant Workspace routes: guests only (no super_admin bypass). */
export function createGuestOnlyBeforeLoad(
  codeOrCodes: PermissionCode | string | readonly (PermissionCode | string)[],
) {
  return () => {
    const { status, permissions, assignments, navigation } = assertProfileReady();
    if (status === 'error') return;
    if (!isGuestRole(assignments)) {
      throw redirect({ to: getFirstAllowedNavPath(navigation) });
    }
    const codes = Array.isArray(codeOrCodes) ? codeOrCodes : [codeOrCodes];
    if (codes.some((c) => can(permissions, c))) return;
    throw redirect({ to: getFirstAllowedNavPath(navigation) });
  };
}

export function createAdminOnlyBeforeLoad() {
  return async () => {
    redirectGuestToWorkspace();
    const { status, assignments, navigation } = assertProfileReady();
    if (status === 'error') return;
    if (isAdminRole(assignments)) return;
    throw redirect({ to: getFirstAllowedNavPath(navigation) });
  };
}

export function createPermissionBeforeLoad(
  codeOrCodes: PermissionCode | string | readonly (PermissionCode | string)[],
) {
  return () => {
    const { status, permissions, assignments, navigation } = assertProfileReady();
    if (status === 'error') return;
    if (isAdminRole(assignments)) return;

    const codes = Array.isArray(codeOrCodes) ? codeOrCodes : [codeOrCodes];
    if (codes.some((c) => can(permissions, c))) return;

    throw redirect({ to: getFirstAllowedNavPath(navigation) });
  };
}
