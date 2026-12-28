/**
 * Run: npx tsx apps/client-api/src/app/workflow-notifications/resolve-recipient-emails.check.ts
 */
import assert from 'node:assert/strict';
import {
  resolveApproverEmails,
  uniqueEmails,
} from './resolve-recipient-emails.js';

async function main() {
  const db = {
    userMapping: {
      findMany: async () => [{ userId: 'owner-1' }, { userId: 'owner-2' }],
    },
    userProfile: {
      findMany: async ({
        where,
      }: {
        where: { id: { in: string[] } };
      }) =>
        where.id.in.map((id) => ({
          email: `${id}@example.com`,
        })),
    },
    delegateUserMapping: {
      findMany: async () => [
        {
          userId: 'owner-1',
          delegateUserId: 'delegate-1',
          delegateType: 'always',
          delegatesFrom: new Date('2020-01-01T00:00:00.000Z'),
          delegatesTo: null,
        },
      ],
    },
  };

  const withoutDelegation = await resolveApproverEmails(
    db,
    {
      roleId: 'role-1',
      departmentId: null,
      delegateUserId: null,
      isReportingManager: false,
      delegationEnabled: false,
    },
    null,
  );
  assert.deepEqual(withoutDelegation.sort(), [
    'owner-1@example.com',
    'owner-2@example.com',
  ]);

  const withDelegation = await resolveApproverEmails(
    db,
    {
      roleId: 'role-1',
      departmentId: null,
      delegateUserId: null,
      isReportingManager: false,
      delegationEnabled: true,
    },
    null,
  );
  assert.equal(withDelegation.length, 3);
  assert.ok(withDelegation.includes('delegate-1@example.com'));

  assert.deepEqual(uniqueEmails([' a@b.com ', 'a@b.com', null]), ['a@b.com']);

  console.log('resolve-recipient-emails.check.ts: ok');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
