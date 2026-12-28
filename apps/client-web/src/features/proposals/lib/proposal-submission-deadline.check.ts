import assert from 'node:assert/strict';
import { isRfpSubmissionDeadlineOpen } from './proposal-submission-deadline.js';

const tomorrow = new Date();
tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
const yesterday = new Date();
yesterday.setUTCDate(yesterday.getUTCDate() - 1);

assert.equal(
  isRfpSubmissionDeadlineOpen(tomorrow.toISOString().slice(0, 10)),
  true,
);
assert.equal(
  isRfpSubmissionDeadlineOpen(yesterday.toISOString().slice(0, 10)),
  false,
);
assert.equal(isRfpSubmissionDeadlineOpen(null), false);

console.log('proposal-submission-deadline.check: ok');
