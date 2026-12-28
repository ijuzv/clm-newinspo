/**
 * Run: pnpm exec tsx apps/client-api/src/app/rfp/resolve-rfp-persist-statuses.check.ts
 */
import assert from 'node:assert/strict';
import {
  initialVendorInvitationStatus,
  resolveRfpPersistStatuses,
} from './resolve-rfp-persist-statuses.js';
import {
  RFP_SAVE_INTENT,
  RFP_STATUS,
  RFP_VENDOR_INVITATION_STATUS,
} from './rfp-status.js';

assert.deepEqual(
  resolveRfpPersistStatuses({
    intent: RFP_SAVE_INTENT.DRAFT,
    bypassWorkflow: false,
  }),
  {
    writeStatus: RFP_STATUS.DRAFT,
    finalStatus: RFP_STATUS.DRAFT,
    mapWorkflow: false,
  },
);

assert.deepEqual(
  resolveRfpPersistStatuses({
    intent: RFP_SAVE_INTENT.SUBMIT,
    bypassWorkflow: true,
  }),
  {
    writeStatus: RFP_STATUS.PUBLISHED,
    finalStatus: RFP_STATUS.PUBLISHED,
    mapWorkflow: false,
  },
);

assert.deepEqual(
  resolveRfpPersistStatuses({
    intent: RFP_SAVE_INTENT.SUBMIT,
    bypassWorkflow: false,
  }),
  {
    writeStatus: RFP_STATUS.SUBMITTED,
    finalStatus: RFP_STATUS.PENDING_APPROVAL,
    mapWorkflow: true,
  },
);

assert.equal(
  initialVendorInvitationStatus(RFP_STATUS.PENDING_APPROVAL),
  RFP_VENDOR_INVITATION_STATUS.OPEN,
);
assert.equal(
  initialVendorInvitationStatus(RFP_STATUS.PUBLISHED),
  RFP_VENDOR_INVITATION_STATUS.OPEN,
);
assert.equal(initialVendorInvitationStatus(RFP_STATUS.DRAFT), null);
assert.equal(initialVendorInvitationStatus(RFP_STATUS.SUBMITTED), null);

console.log('resolve-rfp-persist-statuses.check: ok');
