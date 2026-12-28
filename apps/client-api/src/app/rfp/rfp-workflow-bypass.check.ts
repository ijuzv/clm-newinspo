/**
 * Run: pnpm exec tsx apps/client-api/src/app/rfp/rfp-workflow-bypass.check.ts
 */
import assert from 'node:assert/strict';
import {
  isRfpWorkflowSkipped,
  RFP_MODULE_PREFIX,
} from './rfp-workflow-bypass.js';
import { RFP_SAVE_INTENT, RFP_STATUS, RFP_VENDOR_INVITATION_STATUS } from './rfp-status.js';

assert.equal(RFP_MODULE_PREFIX, 'rfp');
assert.equal(
  isRfpWorkflowSkipped({ isActive: true, skipWorkflowApprovals: true }),
  true,
);
assert.equal(
  isRfpWorkflowSkipped({ isActive: true, skipWorkflowApprovals: false }),
  false,
);
assert.equal(
  isRfpWorkflowSkipped({ isActive: true, skipWorkflowApprovals: null }),
  false,
);
assert.equal(
  isRfpWorkflowSkipped({ isActive: false, skipWorkflowApprovals: true }),
  false,
);
assert.equal(isRfpWorkflowSkipped(null), false);
assert.equal(RFP_SAVE_INTENT.DRAFT, 'draft');
assert.equal(RFP_SAVE_INTENT.SUBMIT, 'submit');
assert.equal(RFP_STATUS.PENDING_APPROVAL, 'pending_approval');
assert.equal(RFP_STATUS.REFER_BACK, 'refer_back');
assert.equal(RFP_STATUS.PUBLISHED, 'published');
assert.equal(RFP_STATUS.OPEN, 'open');
assert.equal(RFP_STATUS.CLOSED, 'closed');
assert.equal(RFP_VENDOR_INVITATION_STATUS.OPEN, 'open');
assert.equal(RFP_VENDOR_INVITATION_STATUS.INVITED, 'invited');
assert.equal(RFP_VENDOR_INVITATION_STATUS.EXPIRED, 'expired');
console.log('rfp-workflow-bypass.check.ts: ok');
