/**
 * Run: pnpm exec tsx apps/client-web/src/features/rfp-management/lib/rfp-attachment-fetch.check.ts
 */
import assert from 'node:assert/strict';
import { PROPOSAL_STATUS } from '@clm/workflow';
import {
  hasVendorClarificationActivity,
  proposalMayHaveDocuments,
} from './rfp-attachment-fetch.js';

assert.equal(proposalMayHaveDocuments(PROPOSAL_STATUS.SUBMITTED), true);
assert.equal(proposalMayHaveDocuments(PROPOSAL_STATUS.UNDER_REVIEW), true);
assert.equal(proposalMayHaveDocuments(PROPOSAL_STATUS.NEED_CLARIFICATION), true);
assert.equal(proposalMayHaveDocuments(PROPOSAL_STATUS.OPEN), false);
assert.equal(proposalMayHaveDocuments(PROPOSAL_STATUS.DRAFT), false);
assert.equal(proposalMayHaveDocuments(PROPOSAL_STATUS.CANCELLED), false);
assert.equal(proposalMayHaveDocuments(PROPOSAL_STATUS.DECLINED), false);
assert.equal(proposalMayHaveDocuments(null), false);

assert.equal(hasVendorClarificationActivity([]), false);
assert.equal(
  hasVendorClarificationActivity([{ clarifications: { unanswered: 0, answered: 0 } }]),
  false,
);
assert.equal(
  hasVendorClarificationActivity([{ clarifications: { unanswered: 1, answered: 0 } }]),
  true,
);

console.log('rfp-attachment-fetch.check: ok');
