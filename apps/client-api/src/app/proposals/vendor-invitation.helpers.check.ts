/**
 * Run: pnpm exec tsx apps/client-api/src/app/proposals/vendor-invitation.helpers.check.ts
 */
import assert from 'node:assert/strict';
import { RFP_STATUS, RFP_VENDOR_INVITATION_STATUS } from '../rfp/rfp-status.js';
import {
  canAskVendorClarification,
  canDeclineInvitation,
  canEditProposal,
  canMarkInvitationViewed,
  canWithdrawProposal,
  isOpenForProposalActions,
  isWithinSubmissionWindow,
} from './vendor-invitation.helpers.js';

const openRfp = {
  rfpStatus: RFP_STATUS.OPEN,
  submissionStartDate: new Date('2026-01-01T00:00:00.000Z'),
  submissionDeadline: new Date('2099-12-31T00:00:00.000Z'),
  evaluationStartDate: new Date('2099-12-31T00:00:00.000Z'),
};

assert.equal(isWithinSubmissionWindow(openRfp), true);
assert.equal(
  isWithinSubmissionWindow({ ...openRfp, rfpStatus: 'closed' }),
  false,
);
assert.equal(isOpenForProposalActions(openRfp), true);
assert.equal(
  isOpenForProposalActions({
    ...openRfp,
    submissionDeadline: new Date('2020-01-01T00:00:00.000Z'),
  }),
  true,
);

assert.equal(canDeclineInvitation(openRfp, 'open'), true);
assert.equal(canDeclineInvitation(openRfp, 'draft'), false);
assert.equal(canDeclineInvitation(openRfp, 'submitted'), false);

assert.equal(
  canMarkInvitationViewed(RFP_VENDOR_INVITATION_STATUS.INVITED),
  true,
);
assert.equal(
  canMarkInvitationViewed(RFP_VENDOR_INVITATION_STATUS.VIEWED),
  false,
);

assert.equal(canEditProposal('open', openRfp), true);
assert.equal(canEditProposal('draft', openRfp), true);
assert.equal(canEditProposal('submitted', openRfp), true);
assert.equal(canEditProposal('under_review', openRfp), false);
assert.equal(canEditProposal('need_clarification', openRfp), false);
assert.equal(
  canEditProposal('open', {
    ...openRfp,
    submissionDeadline: new Date('2020-01-01T00:00:00.000Z'),
  }),
  true,
);
assert.equal(
  canDeclineInvitation(
    {
      ...openRfp,
      submissionDeadline: new Date('2020-01-01T00:00:00.000Z'),
    },
    'open',
  ),
  true,
);
assert.equal(
  canEditProposal('submitted', {
    ...openRfp,
    rfpStatus: RFP_STATUS.CLOSED,
  }),
  false,
);
assert.equal(canEditProposal('withdrawn', openRfp), false);
assert.equal(canEditProposal('declined', openRfp), false);
assert.equal(canWithdrawProposal('submitted', openRfp), true);
assert.equal(canWithdrawProposal('open', openRfp), false);
assert.equal(canWithdrawProposal('under review', openRfp), false);
assert.equal(canWithdrawProposal('draft', openRfp), false);
assert.equal(
  canWithdrawProposal('submitted', {
    ...openRfp,
    rfpStatus: RFP_STATUS.CLOSED,
  }),
  false,
);
assert.equal(
  canWithdrawProposal('open', { ...openRfp, rfpStatus: RFP_STATUS.CLOSED }),
  false,
);
assert.equal(
  canWithdrawProposal('under review', {
    ...openRfp,
    rfpStatus: RFP_STATUS.CLOSED,
  }),
  false,
);
assert.equal(
  canWithdrawProposal('under_review', {
    ...openRfp,
    rfpStatus: RFP_STATUS.UNDER_EVALUATION,
  }),
  true,
);
assert.equal(
  canWithdrawProposal('need_clarification', {
    ...openRfp,
    rfpStatus: RFP_STATUS.UNDER_EVALUATION,
  }),
  true,
);
assert.equal(
  canWithdrawProposal('submitted', {
    ...openRfp,
    rfpStatus: RFP_STATUS.UNDER_EVALUATION,
  }),
  false,
);
assert.equal(
  canWithdrawProposal('open', {
    ...openRfp,
    rfpStatus: RFP_STATUS.UNDER_EVALUATION,
  }),
  false,
);
assert.equal(
  canWithdrawProposal('draft', {
    ...openRfp,
    rfpStatus: RFP_STATUS.UNDER_EVALUATION,
  }),
  false,
);
assert.equal(
  canWithdrawProposal('declined', {
    ...openRfp,
    rfpStatus: RFP_STATUS.UNDER_EVALUATION,
  }),
  false,
);
assert.equal(
  canWithdrawProposal('withdrawn', {
    ...openRfp,
    rfpStatus: RFP_STATUS.UNDER_EVALUATION,
  }),
  false,
);
assert.equal(
  canEditProposal('need_clarification', {
    ...openRfp,
    rfpStatus: RFP_STATUS.UNDER_EVALUATION,
  }),
  true,
);
assert.equal(
  canEditProposal('submitted', {
    ...openRfp,
    rfpStatus: RFP_STATUS.UNDER_EVALUATION,
  }),
  false,
);
assert.equal(
  canWithdrawProposal('submitted', {
    ...openRfp,
    rfpStatus: RFP_STATUS.AWARDED,
  }),
  false,
);
assert.equal(
  canWithdrawProposal('submitted', {
    ...openRfp,
    rfpStatus: RFP_STATUS.REJECTED,
  }),
  false,
);
assert.equal(
  canWithdrawProposal('submitted', {
    ...openRfp,
    rfpStatus: RFP_STATUS.CANCELLED,
  }),
  false,
);
assert.equal(
  canWithdrawProposal('submitted', {
    ...openRfp,
    rfpStatus: RFP_STATUS.PREAWARDAPPROVAL,
  }),
  false,
);
assert.equal(canDeclineInvitation(openRfp, 'submitted'), false);
assert.equal(canDeclineInvitation(openRfp, 'declined'), false);

const pastQuestionDeadline = {
  ...openRfp,
  evaluationStartDate: new Date('2020-01-01T00:00:00.000Z'),
};
assert.equal(canAskVendorClarification(pastQuestionDeadline), false);
const todayUtc = new Date().toISOString().slice(0, 10);
assert.equal(
  canAskVendorClarification({
    ...openRfp,
    evaluationStartDate: new Date(`${todayUtc}T00:00:00.000Z`),
  }),
  true,
);
assert.equal(canAskVendorClarification(openRfp), true);
assert.equal(
  canAskVendorClarification({ ...openRfp, evaluationStartDate: null }),
  false,
);
assert.equal(canAskVendorClarification(openRfp, 'declined'), false);
assert.equal(canAskVendorClarification(openRfp, 'open'), true);
assert.equal(
  canAskVendorClarification(
    {
      ...openRfp,
      rfpStatus: 'closed',
      submissionDeadline: new Date('2020-01-01T00:00:00.000Z'),
      evaluationStartDate: new Date('2099-12-31T00:00:00.000Z'),
    },
    'submitted',
  ),
  false,
);
assert.equal(
  canAskVendorClarification(
    {
      ...openRfp,
      submissionDeadline: new Date('2020-01-01T00:00:00.000Z'),
      evaluationStartDate: new Date('2099-12-31T00:00:00.000Z'),
    },
    'submitted',
  ),
  true,
);
assert.equal(canAskVendorClarification(null, 'open'), false);

console.log('vendor-invitation.helpers.check.ts: ok');
