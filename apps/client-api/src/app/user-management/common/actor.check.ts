/**
 * Smoke: resolveActorProfileId memoizes inside request ALS; throws on miss; normalizes email.
 * Run: npx tsx apps/client-api/src/app/user-management/common/actor.check.ts
 */
import assert from 'node:assert/strict';
import { runWithRequestActorStore } from '../../common/request-actor-store.js';
import { resolveActorProfileId } from './actor.js';

async function main() {
  const session = {
    user: { email: '  Actor@Example.com ', name: 'Actor User' },
  } as never;

  let findUniqueCalls = 0;
  let lastEmail: string | undefined;
  let createCalls = 0;
  const db = {
    userProfile: {
      findUnique: async ({ where }: { where: { email: string } }) => {
        findUniqueCalls += 1;
        lastEmail = where.email;
        return { id: 'profile_1' };
      },
      create: async () => {
        createCalls += 1;
        throw new Error('create must not run in resolve');
      },
    },
  } as never;

  findUniqueCalls = 0;
  await runWithRequestActorStore(async () => {
    const first = await resolveActorProfileId(db, session);
    const second = await resolveActorProfileId(db, session);
    assert.equal(first, 'profile_1');
    assert.equal(second, 'profile_1');
    assert.equal(findUniqueCalls, 1, 'memoized within request store');
    assert.equal(lastEmail, 'actor@example.com', 'email normalized');
  });

  findUniqueCalls = 0;
  await resolveActorProfileId(db, session);
  await resolveActorProfileId(db, session);
  assert.equal(findUniqueCalls, 2, 'cron/no-store still hits DB each call');

  const missDb = {
    userProfile: {
      findUnique: async () => null,
      create: async () => {
        createCalls += 1;
        return { id: 'should-not' };
      },
    },
  } as never;
  await assert.rejects(
    () => resolveActorProfileId(missDb, session),
    /not found/i,
  );
  assert.equal(createCalls, 0, 'miss must not auto-create');

  console.log('actor.check.ts: ok');
}

void main();
