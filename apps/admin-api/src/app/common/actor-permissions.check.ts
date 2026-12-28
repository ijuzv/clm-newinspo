/**
 * Smoke: resolveForProfile memoizes; admin short-circuits without component.findMany.
 * Run: npx tsx apps/admin-api/src/app/common/actor-permissions.check.ts
 */
import assert from 'node:assert/strict';
import { ActorPermissionsService } from './actor-permissions.service.js';
import { runWithRequestActorStore } from './request-actor-store.js';

async function main() {
  let mappingCalls = 0;
  let componentCalls = 0;
  const db = {
    userMapping: {
      findMany: async () => {
        mappingCalls += 1;
        return [{ roleId: 'r1', role: { id: 'r1', code: 'editor' } }];
      },
    },
    component: {
      findMany: async () => {
        componentCalls += 1;
        return [];
      },
    },
    rolePermission: {
      findMany: async () => [
        { component: { code: 'view_user_page', isActive: true } },
      ],
    },
  } as never;

  const service = new ActorPermissionsService(db);

  mappingCalls = 0;
  await runWithRequestActorStore(async () => {
    const first = await service.resolveForProfile('p1');
    const second = await service.resolveForProfile('p1');
    assert.deepEqual(first, second);
    assert.equal(mappingCalls, 1, 'memoized within request store');
    assert.equal(first.isGuest, false);
  });

  mappingCalls = 0;
  await service.resolveForProfile('p1');
  await service.resolveForProfile('p1');
  assert.equal(mappingCalls, 2, 'cron/no-store still hits DB each call');

  const adminDb = {
    userMapping: {
      findMany: async () => [
        { roleId: 'r0', role: { id: 'r0', code: 'super_admin' } },
      ],
    },
    component: {
      findMany: async () => {
        componentCalls += 1;
        return [{ code: 'view_tenants' }];
      },
    },
    rolePermission: { findMany: async () => [] },
  } as never;
  componentCalls = 0;
  const adminSvc = new ActorPermissionsService(adminDb);
  const admin = await adminSvc.resolveForProfile('admin1');
  assert.equal(admin.isAdmin, true);
  assert.deepEqual(admin.permissions, []);
  assert.equal(componentCalls, 0, 'admin must not load all components');

  console.log('admin actor-permissions.check.ts: ok');
}

void main();
