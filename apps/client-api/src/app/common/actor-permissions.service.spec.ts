import { ActorPermissionsService } from './actor-permissions.service.js';
import { runWithRequestActorStore } from './request-actor-store.js';

describe('ActorPermissionsService', () => {
  const db = {
    userMapping: { findMany: jest.fn() },
    component: { findMany: jest.fn() },
    rolePermission: { findMany: jest.fn() },
  };

  const service = new ActorPermissionsService(db as never);

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('loads role permissions for admin', async () => {
    db.userMapping.findMany.mockResolvedValue([
      { roleId: 'r1', role: { id: 'r1', code: 'admin' } },
    ]);
    db.rolePermission.findMany.mockResolvedValue([
      { component: { code: 'view_user_tab', isActive: true } },
      { component: { code: 'view_ask_ai_page', isActive: false } },
    ]);

    const result = await service.resolveForProfile('profile_1');
    expect(result.isAdmin).toBe(true);
    expect(result.permissions).toEqual(['view_user_tab']);
    expect(result.isGuest).toBe(false);
    expect(db.rolePermission.findMany).toHaveBeenCalled();
  });

  it('returns role permission codes for non-admin', async () => {
    db.userMapping.findMany.mockResolvedValue([
      { roleId: 'r2', role: { id: 'r2', code: 'editor' } },
    ]);
    db.rolePermission.findMany.mockResolvedValue([
      { component: { code: 'view_user_tab', isActive: true } },
      { component: { code: 'inactive_perm', isActive: false } },
    ]);

    const result = await service.resolveForProfile('profile_2');
    expect(result.isAdmin).toBe(false);
    expect(result.permissions).toEqual(['view_user_tab']);
  });

  it('memoizes permissions within one request actor store', async () => {
    db.userMapping.findMany.mockResolvedValue([
      { roleId: 'r2', role: { id: 'r2', code: 'editor' } },
    ]);
    db.rolePermission.findMany.mockResolvedValue([
      { component: { code: 'view_user_tab', isActive: true } },
    ]);

    await runWithRequestActorStore(async () => {
      const first = await service.resolveForProfile('profile_2');
      const second = await service.resolveForProfile('profile_2');
      expect(first).toEqual(second);
      expect(db.userMapping.findMany).toHaveBeenCalledTimes(1);
    });
  });

  it('hits DB again outside request actor store (cron fallback)', async () => {
    db.userMapping.findMany.mockResolvedValue([
      { roleId: 'r2', role: { id: 'r2', code: 'editor' } },
    ]);
    db.rolePermission.findMany.mockResolvedValue([
      { component: { code: 'view_user_tab', isActive: true } },
    ]);

    await service.resolveForProfile('profile_2');
    await service.resolveForProfile('profile_2');
    expect(db.userMapping.findMany).toHaveBeenCalledTimes(2);
  });
});
