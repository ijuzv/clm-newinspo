import { SetMetadata } from '@nestjs/common';
import type { PermissionCode } from './permissions.constants.js';

export const REQUIRE_PERMISSION_KEY = 'require_permission';

export type RequirePermissionMeta = {
  codes: PermissionCode[];
  mode: 'any' | 'all';
};

/**
 * Require one or more permission codes on a controller handler.
 *
 * @example `@RequirePermission(PERMISSIONS.VIEW_USER_PAGE)`
 * @example `@RequirePermission([PERMISSIONS.ADD_USER_PAGE, PERMISSIONS.DETAILED_USER_PAGE], 'any')`
 */
export function RequirePermission(
  codeOrCodes: PermissionCode | PermissionCode[],
  mode: 'any' | 'all' = 'any',
) {
  const codes = Array.isArray(codeOrCodes) ? codeOrCodes : [codeOrCodes];
  return SetMetadata(REQUIRE_PERMISSION_KEY, {
    codes,
    mode,
  } satisfies RequirePermissionMeta);
}
