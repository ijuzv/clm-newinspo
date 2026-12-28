import type { PermissionCode } from './constants.js';

export function can(
  permissions: readonly string[],
  code: PermissionCode | string,
): boolean {
  return permissions.includes(code);
}

export function canAny(
  permissions: readonly string[],
  codes: readonly (PermissionCode | string)[],
): boolean {
  return codes.some((code) => permissions.includes(code));
}

export function canAll(
  permissions: readonly string[],
  codes: readonly (PermissionCode | string)[],
): boolean {
  return codes.every((code) => permissions.includes(code));
}
