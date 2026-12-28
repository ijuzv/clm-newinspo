/**
 * Run: npx tsx apps/client-api/src/app/welcome-notifications/build-vendor-invite-notification-context.check.ts
 */
import assert from 'node:assert/strict';
import { buildVendorInviteNotificationContext } from './build-vendor-invite-notification-context.js';

const ctx = buildVendorInviteNotificationContext({
  recipientName: 'Vignesh U',
  email: 'vignesh.u+22@sstcloud.com.au',
  rfpName: 'Cloud Infrastructure RFP',
  organisationName: 'Acme Corporation',
  submissionDeadline: new Date('2026-08-18T00:00:00.000Z'),
});

assert.equal(ctx.recipient_name, 'Vignesh U');
assert.equal(ctx.rfp_name, 'Cloud Infrastructure RFP');
assert.equal(ctx.organization_name, 'Acme Corporation');
assert.equal(ctx.organisation_name, 'Acme Corporation');
assert.equal(ctx.submission_deadline, '18/08/2026');
assert.equal(ctx.redirect_link, ctx.action_link);
assert.match(String(ctx.action_link), /\/proposals$/);
assert.match(String(ctx.action_link_html), /View RFP/);
assert.match(String(ctx.action_link_html), /href="[^"]+\/proposals"/);

console.log('build-vendor-invite-notification-context.check: ok');
