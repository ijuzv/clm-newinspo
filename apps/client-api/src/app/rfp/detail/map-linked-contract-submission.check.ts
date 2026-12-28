/**
 * Run: pnpm exec tsx apps/client-api/src/app/rfp/detail/map-linked-contract-submission.check.ts
 */
import assert from 'node:assert/strict';
import { mapLinkedContractSubmission } from './map-linked-contract-submission.js';

const mapped = mapLinkedContractSubmission({
  id: 'sub-1',
  formSubmissionsCode: 'CTR-001',
  status: 'in_progress',
  isActive: true,
  createdAt: new Date('2026-01-15T10:00:00.000Z'),
  contractStartDate: new Date('2026-02-01T00:00:00.000Z'),
  contractEndDate: new Date('2026-12-31T00:00:00.000Z'),
  budgetCurrency: 'USD',
  budgetValue: { toString: () => '125000' },
  requestorName: 'Jane Doe',
  formTemplate: { title: 'MSA Template' },
  vendor: { organisationName: 'Acme', organisationCode: 'ACM' },
  departments: { name: 'Facilities', code: 'FAC' },
  createdByProfile: null,
});

assert.equal(mapped.reference, 'CTR-001');
assert.equal(mapped.title, 'MSA Template');
assert.equal(mapped.contractValue, 'USD 125000');
assert.equal(mapped.contractStartDate, '2026-02-01');
assert.equal(mapped.createdBy, 'Jane Doe');

console.log('map-linked-contract-submission.check: ok');
