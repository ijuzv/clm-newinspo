/**
 * Run: pnpm exec tsx apps/client-api/src/app/proposal-evaluation/proposal-status.helpers.check.ts
 */
import assert from 'node:assert/strict';
import {
  allProposalClarificationsAnswered,
  isProposalEvaluable,
  isProposalSelectable,
  isProposalViewable,
  isRfpProposalRowViewable,
  resolveProposalStatusAfterClarificationRespond,
  canVendorResubmitAfterClarification,
} from './proposal-status.helpers.js';
import { PROPOSAL_STATUS } from './proposal-evaluation.constants.js';
import { RFP_STATUS } from '../rfp/rfp-status.js';

assert.equal(isProposalEvaluable(PROPOSAL_STATUS.UNDER_REVIEW), true);
assert.equal(isProposalEvaluable(PROPOSAL_STATUS.NEED_CLARIFICATION), true);
assert.equal(isProposalEvaluable(PROPOSAL_STATUS.SUBMITTED), false);
assert.equal(isProposalEvaluable(PROPOSAL_STATUS.WITHDRAWN), false);

assert.equal(isProposalSelectable(PROPOSAL_STATUS.UNDER_REVIEW), true);
assert.equal(isProposalSelectable(PROPOSAL_STATUS.NEED_CLARIFICATION), false);
assert.equal(isProposalSelectable(PROPOSAL_STATUS.SUBMITTED), false);

assert.equal(isProposalViewable(PROPOSAL_STATUS.UNDER_REVIEW), true);
assert.equal(isProposalViewable(PROPOSAL_STATUS.SELECTED), true);
assert.equal(isProposalViewable(PROPOSAL_STATUS.REJECTED), true);
assert.equal(isProposalViewable(PROPOSAL_STATUS.WITHDRAWN), true);
assert.equal(isProposalViewable(PROPOSAL_STATUS.SUBMITTED), false);
assert.equal(isProposalViewable(PROPOSAL_STATUS.NEED_CLARIFICATION), true);

assert.equal(
  isRfpProposalRowViewable(
    RFP_STATUS.UNDER_EVALUATION,
    PROPOSAL_STATUS.UNDER_REVIEW,
  ),
  true,
);
assert.equal(
  isRfpProposalRowViewable(
    RFP_STATUS.UNDER_EVALUATION,
    PROPOSAL_STATUS.NEED_CLARIFICATION,
  ),
  true,
);
assert.equal(
  isRfpProposalRowViewable(
    RFP_STATUS.AWARDED,
    PROPOSAL_STATUS.SELECTED,
  ),
  true,
);
assert.equal(
  isRfpProposalRowViewable(
    RFP_STATUS.UNDER_EVALUATION,
    PROPOSAL_STATUS.SUBMITTED,
  ),
  false,
);
assert.equal(
  isRfpProposalRowViewable(RFP_STATUS.OPEN, PROPOSAL_STATUS.UNDER_REVIEW),
  false,
);

assert.equal(
  resolveProposalStatusAfterClarificationRespond(
    true,
    PROPOSAL_STATUS.NEED_CLARIFICATION,
  ),
  PROPOSAL_STATUS.UNDER_REVIEW,
);
assert.equal(
  resolveProposalStatusAfterClarificationRespond(
    false,
    PROPOSAL_STATUS.NEED_CLARIFICATION,
  ),
  PROPOSAL_STATUS.NEED_CLARIFICATION,
);
assert.equal(
  resolveProposalStatusAfterClarificationRespond(
    true,
    PROPOSAL_STATUS.UNDER_REVIEW,
  ),
  PROPOSAL_STATUS.UNDER_REVIEW,
);

assert.equal(
  allProposalClarificationsAnswered([
    { vendorResponse: 'yes', status: 'vendor responded' },
  ]),
  true,
);
assert.equal(
  allProposalClarificationsAnswered([
    { vendorResponse: null, status: 'open' },
    { vendorResponse: 'done', status: 'vendor responded' },
  ]),
  false,
);

assert.equal(
  canVendorResubmitAfterClarification({
    proposalStatus: PROPOSAL_STATUS.NEED_CLARIFICATION,
    rfpStatus: RFP_STATUS.UNDER_EVALUATION,
    hasProposalClarifications: true,
  }),
  true,
);
assert.equal(
  canVendorResubmitAfterClarification({
    proposalStatus: PROPOSAL_STATUS.UNDER_REVIEW,
    rfpStatus: RFP_STATUS.UNDER_EVALUATION,
    hasProposalClarifications: true,
  }),
  true,
);
assert.equal(
  canVendorResubmitAfterClarification({
    proposalStatus: PROPOSAL_STATUS.UNDER_REVIEW,
    rfpStatus: RFP_STATUS.UNDER_EVALUATION,
    hasProposalClarifications: false,
  }),
  false,
);
assert.equal(
  canVendorResubmitAfterClarification({
    proposalStatus: PROPOSAL_STATUS.SUBMITTED,
    rfpStatus: RFP_STATUS.UNDER_EVALUATION,
    hasProposalClarifications: true,
  }),
  false,
);

console.log('proposal-status.helpers.check.ts: ok');
