/**
 * ponytail: shared approval → UI step mapper.
 * Run: npx tsx apps/client-api/src/app/common/workflow-step-status.check.ts
 */
import assert from 'node:assert/strict';
import { SUBMISSION_APPROVAL_STATUS } from '@clm/workflow';
import { mapApprovalStatus } from './workflow-step-status.js';

assert.equal(mapApprovalStatus(SUBMISSION_APPROVAL_STATUS.APPROVED), 'completed');
assert.equal(mapApprovalStatus(SUBMISSION_APPROVAL_STATUS.REJECT), 'rejected');
assert.equal(mapApprovalStatus(SUBMISSION_APPROVAL_STATUS.PENDING), 'in_progress');
assert.equal(
  mapApprovalStatus(SUBMISSION_APPROVAL_STATUS.ESIGN_INITIATED),
  'in_progress',
);
assert.equal(
  mapApprovalStatus(SUBMISSION_APPROVAL_STATUS.REFER_BACK),
  'in_progress',
);
assert.equal(mapApprovalStatus(SUBMISSION_APPROVAL_STATUS.UPCOMING), 'pending');

console.log('workflow-step-status.check.ts: ok');
