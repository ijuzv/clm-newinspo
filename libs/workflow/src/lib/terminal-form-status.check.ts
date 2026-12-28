/**
 * ponytail: assert-based self-check for terminal form status after final approval.
 * Run: npx tsx libs/workflow/src/lib/terminal-form-status.check.ts
 */
import assert from 'node:assert/strict';
import { FORM_SUBMISSION_STATUS } from './constants/status.js';
import { resolveFormStatusAfterFinalApproval } from './terminal-form-status.js';

assert.equal(
  resolveFormStatusAfterFinalApproval({ counterPartySignRequired: false }),
  FORM_SUBMISSION_STATUS.EXECUTED,
);

assert.equal(
  resolveFormStatusAfterFinalApproval({ counterPartySignRequired: true }),
  FORM_SUBMISSION_STATUS.COMPLETED,
);

console.log('terminal-form-status.check: ok');
