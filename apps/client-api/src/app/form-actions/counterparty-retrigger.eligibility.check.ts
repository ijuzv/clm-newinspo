/**
 * Run: npx tsx apps/client-api/src/app/form-actions/counterparty-retrigger.eligibility.check.ts
 */
import assert from 'node:assert/strict';
import { FORM_SUBMISSION_STATUS } from '@clm/workflow';
import {
  isCounterpartyRetriggerEligible,
  parseFinalLite,
} from './counterparty-retrigger.eligibility.js';

const base = {
  actorProfileId: 'req-1',
  formCreatedBy: 'req-1',
  formStatus: FORM_SUBMISSION_STATUS.COMPLETED,
  counterPartySignRequired: true,
  counterpartySignType: 'Online',
  counterpartySignStatus: 'pending',
  signatureOverallStatus: 'InProgress',
  final: { requested: true, mode: 'automatic' } as const,
};

assert.equal(isCounterpartyRetriggerEligible(base), true);

assert.equal(
  isCounterpartyRetriggerEligible({
    ...base,
    formCreatedBy: 'other',
  }),
  false,
);

assert.equal(
  isCounterpartyRetriggerEligible({
    ...base,
    formStatus: FORM_SUBMISSION_STATUS.ESIGN_INITIATED,
  }),
  false,
);

assert.equal(
  isCounterpartyRetriggerEligible({
    ...base,
    counterpartySignType: 'Offline',
  }),
  false,
);

assert.equal(
  isCounterpartyRetriggerEligible({
    ...base,
    counterpartySignStatus: 'completed',
  }),
  false,
);

assert.equal(
  isCounterpartyRetriggerEligible({
    ...base,
    signatureOverallStatus: 'Completed',
  }),
  false,
);

assert.equal(
  isCounterpartyRetriggerEligible({
    ...base,
    signatureOverallStatus: 'Declined',
  }),
  true,
);

assert.equal(
  isCounterpartyRetriggerEligible({
    ...base,
    final: { requested: true, mode: 'manual' },
  }),
  false,
);

assert.deepEqual(parseFinalLite(null), null);
assert.deepEqual(parseFinalLite({ requested: true, mode: 'automatic' }), {
  requested: true,
  mode: 'automatic',
});

console.log('counterparty-retrigger.eligibility.check: ok');
