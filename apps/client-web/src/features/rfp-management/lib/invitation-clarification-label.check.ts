/**
 * Run: pnpm exec tsx apps/client-web/src/features/rfp-management/lib/invitation-clarification-label.check.ts
 */
import assert from 'node:assert/strict';
import { formatInvitationClarificationLabel } from './invitation-clarification-label.js';

function t(key: string, opts?: Record<string, unknown>): string {
  if (key.endsWith('openCount')) return `${opts?.count} Open`;
  if (key.endsWith('closedCount')) return `${opts?.count} Closed`;
  return key;
}

assert.equal(formatInvitationClarificationLabel(0, 0, t), null);
assert.equal(formatInvitationClarificationLabel(2, 0, t), '2 Open');
assert.equal(formatInvitationClarificationLabel(0, 1, t), '1 Closed');
assert.equal(
  formatInvitationClarificationLabel(2, 3, t),
  '2 Open, 3 Closed',
);

console.log('invitation-clarification-label.check.ts: ok');
