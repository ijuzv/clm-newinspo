/**
 * Run: npx tsx apps/client-api/src/app/vendors/nda-notification-decision.check.ts
 */
import assert from 'node:assert/strict';
import {
  buildNdaNotificationContext,
  buildNdaRejectedNotificationContext,
} from './build-nda-notification-context.js';
import {
  organisationNdaNotifyCode,
  shouldNotifyVendorNdaUpload,
} from './nda-notification-decision.js';

assert.equal(
  organisationNdaNotifyCode({ hadPriorNda: false, activeVendorCount: 0 }),
  null,
);
assert.equal(
  organisationNdaNotifyCode({ hadPriorNda: true, activeVendorCount: 0 }),
  null,
);
assert.equal(
  organisationNdaNotifyCode({ hadPriorNda: false, activeVendorCount: 2 }),
  'organisation_nda_uploaded',
);
assert.equal(
  organisationNdaNotifyCode({ hadPriorNda: true, activeVendorCount: 1 }),
  'organisation_nda_updated',
);
assert.equal(shouldNotifyVendorNdaUpload(false), true);
assert.equal(shouldNotifyVendorNdaUpload(true), false);

const ctx = buildNdaNotificationContext({
  recipientName: 'Priya Shah',
  fileName: 'NDA-2026.pdf',
  uploadedAt: new Date('2026-10-20T00:00:00.000Z'),
  actionPath: '/vendor-management/org-1',
  vendorName: 'Acme Supplies',
});
assert.equal(ctx.recipient_name, 'Priya Shah');
assert.equal(ctx.vendor_name, 'Acme Supplies');
assert.equal(ctx.file_name, 'NDA-2026.pdf');
assert.equal(ctx.uploaded_date, '20/10/2026');
assert.match(String(ctx.action_link), /\/vendor-management\/org-1$/);
assert.equal('uploaded_by' in ctx, false);

const rejected = buildNdaRejectedNotificationContext({
  recipientName: 'Acme Supplies',
  reason: '  The signature is missing on page 2.  ',
  actionPath: '/vendor-management/org-1',
});
assert.equal(rejected.recipient_name, 'Acme Supplies');
assert.equal(rejected.reason, 'The signature is missing on page 2.');
assert.equal('vendor_name' in rejected, false);
assert.match(String(rejected.action_link), /\/vendor-management\/org-1$/);

console.log('nda-notification-decision.check: ok');
