import { ApiError } from './api-error.js';
import {
  toLowerSnake,
  toUpperSnake,
  uniqueCode,
  uniquePermissionKey,
} from './codes.js';

describe('codes helpers', () => {
  it('toUpperSnake converts display names', () => {
    expect(toUpperSnake('Legal Ops')).toBe('LEGAL_OPS');
    expect(toUpperSnake('  finance ')).toBe('FINANCE');
  });

  it('toLowerSnake converts display names', () => {
    expect(toLowerSnake('Users Tab')).toBe('users_tab');
  });

  it('uniqueCode returns base when free', async () => {
    const code = await uniqueCode('legal_ops', async () => false);
    expect(code).toBe('legal_ops');
  });

  it('uniqueCode throws when base exists (no _2 suffix)', async () => {
    await expect(
      uniqueCode('general', async () => true, 'Department already exists.'),
    ).rejects.toMatchObject({
      code: 'CODE_ALREADY_EXISTS',
      message: 'Department already exists.',
    });
    await expect(
      uniqueCode('general', async () => true),
    ).rejects.toBeInstanceOf(ApiError);
  });

  it('uniquePermissionKey strips page/tab from name and appends type', async () => {
    const key = await uniquePermissionKey(
      'user-management',
      'Users Tab',
      'tab',
      async () => false,
    );
    expect(key).toBe('user-management.users_tab');
  });

  it('uniquePermissionKey throws when key exists', async () => {
    await expect(
      uniquePermissionKey(
        'user-management',
        'Users',
        'tab',
        async () => true,
      ),
    ).rejects.toMatchObject({ code: 'CODE_ALREADY_EXISTS' });
  });
});
