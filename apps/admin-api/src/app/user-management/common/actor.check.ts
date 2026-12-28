/**
 * Smoke: admin resolveActorProfileId memoizes inside request ALS; throws on miss.
 * Run: npx tsx apps/admin-api/src/app/user-management/common/actor.check.ts
 */
import assert from 'node:assert/strict';
import { runWithRequestActorStore } from '../../common/request-actor-store.js';
import { resolveActorProfileId } from './actor.js';

async function main() {
  const session = {
    user: { email: '  Admin@Example.com ', name: 'Admin User' },
  } as never;

  let findUniqueCalls = 0;
  let lastEmail: string | undefined;
  const db = {
    userProfile: {
      findUnique: async ({ where }: { where: { email: string } }) => {
        findUniqueCalls += 1;
        lastEmail = where.email;
        return { id: 'admin_profile_1' };
      },
    },
  } as never;

  findUniqueCalls = 0;
  await runWithRequestActorStore(async () => {
    const first = await resolveActorProfileId(db, session);
    const second = await resolveActorProfileId(db, session);
    assert.equal(first, 'admin_profile_1');
    assert.equal(second, 'admin_profile_1');
    assert.equal(findUniqueCalls, 1, 'memoized within request store');
    assert.equal(lastEmail, 'admin@example.com', 'email normalized');
  });

  findUniqueCalls = 0;
  await resolveActorProfileId(db, session);
  await resolveActorProfileId(db, session);
  assert.equal(findUniqueCalls, 2, 'cron/no-store still hits DB each call');

  await assert.rejects(
    () =>
      resolveActorProfileId(
        { userProfile: { findUnique: async () => null } } as never,
        session,
      ),
    /not found/i,
  );

  console.log('admin actor.check.ts: ok');
}

void main();
