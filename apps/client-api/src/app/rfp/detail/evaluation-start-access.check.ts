/**
 * Run: pnpm exec tsx apps/client-api/src/app/rfp/detail/evaluation-start-access.check.ts
 */
import assert from 'node:assert/strict';
import { RFP_STATUS, RFP_VENDOR_INVITATION_STATUS } from '../rfp-status.js';
import { PROPOSAL_STATUS } from '../../proposal-evaluation/proposal-evaluation.constants.js';
import { RFP_DETAIL_TAB_TYPES } from './constants/tab-types.js';
import { resolveEvaluationStartAccess } from './evaluation-start-access.js';

const base = {
  tabType: RFP_DETAIL_TAB_TYPES.MY_REQUEST,
  actorProfileId: 'req-1',
  createdBy: 'req-1',
  rfpStatus: RFP_STATUS.OPEN,
};

const noWarning = resolveEvaluationStartAccess({
  ...base,
  proposalStatuses: [
    PROPOSAL_STATUS.SUBMITTED,
    PROPOSAL_STATUS.SUBMITTED,
    PROPOSAL_STATUS.SUBMITTED,
    PROPOSAL_STATUS.SUBMITTED,
  ],
  invitations: [
    { name: 'A', status: RFP_VENDOR_INVITATION_STATUS.RESPONDED },
    { name: 'B', status: RFP_VENDOR_INVITATION_STATUS.RESPONDED },
    { name: 'C', status: RFP_VENDOR_INVITATION_STATUS.DECLINED },
    { name: 'D', status: RFP_VENDOR_INVITATION_STATUS.DECLINED },
  ],
});
assert.equal(noWarning.canStartEvaluationWorkflow, true);
assert.equal(noWarning.isEvaluationWorkflowWarning, false);
assert.equal(noWarning.evaluationWorkflowWarningMessage, null);

const withWarning = resolveEvaluationStartAccess({
  ...base,
  proposalStatuses: [
    PROPOSAL_STATUS.SUBMITTED,
    PROPOSAL_STATUS.SUBMITTED,
    PROPOSAL_STATUS.SUBMITTED,
    PROPOSAL_STATUS.SUBMITTED,
    PROPOSAL_STATUS.OPEN,
    PROPOSAL_STATUS.DRAFT,
  ],
  invitations: [
    { name: 'Acme Corp', status: RFP_VENDOR_INVITATION_STATUS.RESPONDED },
    { name: 'Beta Ltd', status: RFP_VENDOR_INVITATION_STATUS.RESPONDED },
    { name: 'Gamma Inc', status: RFP_VENDOR_INVITATION_STATUS.VIEWED },
    { name: 'Delta Co', status: RFP_VENDOR_INVITATION_STATUS.INVITED },
  ],
});
assert.equal(withWarning.canStartEvaluationWorkflow, true);
assert.equal(withWarning.isEvaluationWorkflowWarning, true);
assert.equal(
  withWarning.evaluationWorkflowWarningMessage?.includes('Gamma Inc'),
  true,
);
assert.equal(
  withWarning.evaluationWorkflowWarningMessage?.includes('Delta Co'),
  true,
);

const noSubmitted = resolveEvaluationStartAccess({
  ...base,
  proposalStatuses: [PROPOSAL_STATUS.DRAFT, PROPOSAL_STATUS.OPEN],
  invitations: [
    { name: 'A', status: RFP_VENDOR_INVITATION_STATUS.INVITED },
  ],
});
assert.equal(noSubmitted.canStartEvaluationWorkflow, false);

const published = resolveEvaluationStartAccess({
  ...base,
  rfpStatus: RFP_STATUS.PUBLISHED,
  proposalStatuses: [PROPOSAL_STATUS.SUBMITTED],
  invitations: [],
});
assert.equal(published.canStartEvaluationWorkflow, false);

console.log('evaluation-start-access.check.ts: ok');
