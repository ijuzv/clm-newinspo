/**
 * Run: pnpm exec tsx apps/client-api/src/app/proposals/proposal-submission.mapper.check.ts
 */
import assert from 'node:assert/strict';
import { mapProposalSubmissionColumns } from './proposal-submission.mapper.js';

const mapped = mapProposalSubmissionColumns({
  payload: {
    currency: { amount: '10', currency: 'AED' },
    proposal_summary: 'Summary text',
    proposed_response: 'We will deliver X',
    total_proposal_amount: 1250.5,
    proposal_declaration: true,
    authorized_representative_name: 'Jane Vendor',
    authorized_representative_email: 'jane@vendor.test',
  },
});

assert.equal(mapped.currency, 'AED');
assert.equal(mapped.proposalSummary, 'Summary text');
assert.equal(mapped.proposedSolution, 'We will deliver X');
assert.equal(String(mapped.proposalAmount), '1250.5');
assert.equal(mapped.declaration, true);
assert.equal(mapped.vendorRepresentativeName, 'Jane Vendor');
assert.equal(mapped.vendorRepresentativeEmail, 'jane@vendor.test');

const overridden = mapProposalSubmissionColumns({
  payload: { proposal_summary: 'From payload' },
  proposalSummary: 'From dto',
  currency: 'USD',
});
assert.equal(overridden.proposalSummary, 'From dto');
assert.equal(overridden.currency, 'USD');

console.log('proposal-submission.mapper.check.ts: ok');
