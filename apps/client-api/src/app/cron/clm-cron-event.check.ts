/**
 * Run: npx tsx apps/client-api/src/app/cron/clm-cron-event.check.ts
 */
import assert from 'node:assert/strict';
import { CLM_CRON_JOB, parseClmCronEvent } from './clm-cron-event.js';

assert.equal(parseClmCronEvent(null), null);
assert.equal(parseClmCronEvent({}), null);
assert.equal(parseClmCronEvent({ clmCronJob: 'nope' }), null);
assert.equal(
  parseClmCronEvent({ clmCronJob: CLM_CRON_JOB.TENANT_CAPACITY_RECONCILE }),
  CLM_CRON_JOB.TENANT_CAPACITY_RECONCILE,
);
assert.equal(
  parseClmCronEvent({
    clmCronJob: CLM_CRON_JOB.INITIATE_ONLINE_FINAL,
    formId: '01a119ea-7d61-7760-8aa8-f7e885e4d58f',
  }),
  CLM_CRON_JOB.INITIATE_ONLINE_FINAL,
);

console.log('clm-cron-event.check.ts: ok');
