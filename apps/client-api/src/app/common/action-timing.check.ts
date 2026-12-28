/**
 * Run: pnpm exec tsx apps/client-api/src/app/common/action-timing.check.ts
 */
import assert from 'node:assert/strict';
import { createActionTiming } from './action-timing.js';

const timing = createActionTiming({
  domain: 'contract',
  action: 'approve',
  entityId: 'form-1',
});

timing.mark('check_user');
busyWait(5);
timing.mark('load_data');
busyWait(5);
timing.mark('check_rules');
busyWait(5);
timing.mark('save_action');
busyWait(5);
timing.finish({ ok: true });

const steps = timing.steps();
assert.ok(steps.check_user != null && steps.check_user >= 0, 'check_user');
assert.ok(steps.load_data != null && steps.load_data >= 0, 'load_data');
assert.ok(steps.check_rules != null && steps.check_rules >= 0, 'check_rules');
assert.ok(steps.save_action != null && steps.save_action >= 0, 'save_action');

const sum = Object.values(steps).reduce((a, b) => a + b, 0);
const total = timing.totalMs();
assert.ok(
  Math.abs(sum - total) <= 50,
  `step sum ${sum} should be near total ${total}`,
);

const failTiming = createActionTiming({
  domain: 'rfp',
  action: 'unknown',
  entityId: 'unknown',
});
failTiming.setMeta({ action: 'reject', entityId: 'rfp-1' });
failTiming.mark('check_user');
busyWait(2);
failTiming.finish({ ok: false, error: 'ConflictException' });
assert.equal(failTiming.steps().check_user != null, true);

const side = createActionTiming({
  domain: 'contract',
  action: 'approve',
  entityId: 'form-2',
  path: 'after_response',
});
side.mark('send_action_email');
busyWait(3);
side.mark('send_executed_email');
busyWait(3);
side.finish({ ok: true });
assert.ok(side.steps().send_action_email != null, 'send_action_email');
assert.ok(side.steps().send_executed_email != null, 'send_executed_email');

console.log('action-timing.check.ts: ok');

function busyWait(ms: number): void {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    /* spin */
  }
}
