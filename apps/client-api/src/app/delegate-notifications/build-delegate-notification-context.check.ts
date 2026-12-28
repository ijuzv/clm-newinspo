import assert from 'node:assert/strict';
import { buildDelegateNotificationContext } from './build-delegate-notification-context.js';

const ctx = buildDelegateNotificationContext({
  ownerName: 'Ada',
  delegateName: 'Sam',
  delegateFrom: '2026-01-01',
  delegateTo: '2026-12-31',
  disabledDate: '2026-07-29',
});

assert.equal(ctx.actual_user_name, 'Ada');
assert.equal(ctx.delegate_user_name, 'Sam');
assert.equal(ctx.start_date, '2026-01-01');
assert.equal(ctx.end_date, '2026-12-31');
assert.equal(ctx.disabled_date, '2026-07-29');
assert.equal('contract_id' in ctx, false);

console.log('build-delegate-notification-context.check: ok');
