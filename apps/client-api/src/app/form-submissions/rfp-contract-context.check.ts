import assert from 'node:assert/strict';
import { RFP_STATUS } from '../rfp/rfp-status.js';
import type { RfpContractContext } from './rfp-contract-context.js';

const sampleContext: RfpContractContext = {
  rfpSubmissionId: 'rfp-1',
  rfpNumber: 'RFP-001',
  rfpName: 'Test RFP',
  department: { id: 'd-1', code: 'FIN', name: 'Finance' },
  vendor: { id: 'v-1', code: 'ACME', name: 'Acme Corp' },
  budgetValue: { amount: '50000', currency: 'USD' },
  awardedProposalId: 'prop-1',
};

assert.equal(sampleContext.vendor.code, 'ACME');
assert.equal(sampleContext.budgetValue.amount, '50000');
assert.equal(RFP_STATUS.AWARDED, 'awarded');
