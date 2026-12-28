/**
 * Run: pnpm exec tsx apps/client-api/src/app/workflow-notifications/mid-level-approved.guard.check.ts
 */
import assert from 'node:assert/strict';
import { FORM_SUBMISSION_STATUS } from '@clm/workflow';
import { shouldSendMidLevelApprovedToRequestor } from './mid-level-approved.guard.js';

assert.equal(
  shouldSendMidLevelApprovedToRequestor(FORM_SUBMISSION_STATUS.PENDING),
  true,
);
assert.equal(
  shouldSendMidLevelApprovedToRequestor(FORM_SUBMISSION_STATUS.ESIGN_INITIATED),
  false,
);
assert.equal(
  shouldSendMidLevelApprovedToRequestor(FORM_SUBMISSION_STATUS.COMPLETED),
  false,
);
assert.equal(
  shouldSendMidLevelApprovedToRequestor(FORM_SUBMISSION_STATUS.EXECUTED),
  false,
);
assert.equal(
  shouldSendMidLevelApprovedToRequestor(FORM_SUBMISSION_STATUS.APPROVED),
  false,
);

console.log('mid-level-approved.guard.check.ts: ok');
