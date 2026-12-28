import { SetMetadata } from '@nestjs/common';
import type { PermissionCode } from './permissions.constants.js';

export const REQUIRE_PERMISSION_KEY = 'require_permission';

export type RequirePermissionMeta = {
  codes: PermissionCode[];
  mode: 'any' | 'all';
};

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
