import assert from 'node:assert/strict';
import { PROPOSAL_AWARD_NOTIFICATION_TEMPLATE_CODE } from '../workflow-notifications/template-codes.js';

assert.equal(
  PROPOSAL_AWARD_NOTIFICATION_TEMPLATE_CODE.AWARDED,
  'proposal_awarded',
);
assert.equal(
  PROPOSAL_AWARD_NOTIFICATION_TEMPLATE_CODE.NOT_SELECTED,
  'proposal_not_selected',
);
assert.equal(
  PROPOSAL_AWARD_NOTIFICATION_TEMPLATE_CODE.CONTRACT_CREATION_REQUIRED,
  'contract_creation_required',
);
