/**
 * Run: npx tsx apps/admin-api/src/app/common/emails-for-role.check.ts
 */
import assert from 'node:assert/strict';
import { selectActiveRoleEmails, type RoleEmailRow } from './emails-for-role.js';
import { shouldRequeueOutbox } from '../../../../../libs/notification/admin/src/lib/requeue-outbox.js';

const today = new Date(Date.UTC(2026, 9, 20));

function row(overrides: Partial<RoleEmailRow> = {}): RoleEmailRow {
  return {
    email: 'Ada@Example.com',
    userActive: true,
    roleActive: true,
    mappingActive: true,
    effectiveFrom: new Date(Date.UTC(2026, 9, 1)),
    effectiveTo: null,
    ...overrides,
  };
}

const kept = selectActiveRoleEmails(
  [
    row(),
    row({ email: ' ada@example.com ' }),
    row({ email: 'old@example.com', effectiveTo: new Date(Date.UTC(2026, 9, 19)) }),
    row({ email: 'later@example.com', effectiveFrom: new Date(Date.UTC(2026, 9, 21)) }),
    row({ email: 'ends-today@example.com', effectiveTo: today }),
    row({ userActive: false, email: 'user-off@example.com' }),
    row({ roleActive: false, email: 'role-off@example.com' }),
    row({ mappingActive: false, email: 'map-off@example.com' }),
    row({ email: '   ' }),
  ],
  today,
);

assert.deepEqual(kept, ['ada@example.com', 'ends-today@example.com']);

assert.equal(shouldRequeueOutbox('failed', false), true);
assert.equal(shouldRequeueOutbox('published', false), true);
assert.equal(shouldRequeueOutbox('published', true), false);
assert.equal(shouldRequeueOutbox('failed', true), false);
assert.equal(shouldRequeueOutbox('pending', false), false);
assert.equal(shouldRequeueOutbox('processing', false), false);

console.log('emails-for-role.check.ts: ok');
