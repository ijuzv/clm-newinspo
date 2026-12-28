/** Mirrors client-web permission check helpers (same algorithm). */

function can(permissions: readonly string[], code: string): boolean {
  return permissions.includes(code);
}

function canAny(
  permissions: readonly string[],
  codes: readonly string[],
): boolean {
  return codes.some((code) => permissions.includes(code));
}

function canAll(
  permissions: readonly string[],
  codes: readonly string[],
): boolean {
  return codes.every((code) => permissions.includes(code));
}

describe('permission check helpers', () => {
  const perms = ['view_user_page', 'add_user_page'];

  it('can matches exact code', () => {
    expect(can(perms, 'view_user_page')).toBe(true);
    expect(can(perms, 'delete_user_page')).toBe(false);
  });

  it('canAny requires one match', () => {
    expect(canAny(perms, ['delete_user_page', 'add_user_page'])).toBe(true);
    expect(canAny(perms, ['delete_user_page'])).toBe(false);
  });

  it('canAll requires every code', () => {
    expect(canAll(perms, ['view_user_page', 'add_user_page'])).toBe(true);
    expect(canAll(perms, ['view_user_page', 'delete_user_page'])).toBe(false);
  });
});
