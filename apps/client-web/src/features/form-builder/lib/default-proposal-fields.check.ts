/**
 * Run: pnpm exec tsx apps/client-web/src/features/form-builder/lib/default-proposal-fields.check.ts
 */
import assert from 'node:assert/strict';
import {
  applyProposalFieldDefaults,
  createDefaultProposalFields,
} from './default-proposal-fields.js';
import type { FormField } from './form-types.js';

const seeded = createDefaultProposalFields();
const currencyIdx = seeded.findIndex((f) => f.fieldKey === 'currency');
const amountIdx = seeded.findIndex((f) => f.fieldKey === 'total_proposal_amount');
assert.equal(seeded.length, 18);
assert.equal(seeded[currencyIdx]?.currencyCodeOnly, true);
assert.equal(currencyIdx, amountIdx - 1);
assert.ok(
  currencyIdx > seeded.findIndex((f) => f.id === 'prp-sec-pricing'),
);
assert.equal(
  seeded.find((f) => f.fieldKey === 'include_pricing_criteria')?.defaultValue,
  'true',
);
assert.ok(
  !seeded.some((f) =>
    ['subtotal', 'total_discount', 'total_tax'].includes(f.fieldKey ?? ''),
  ),
);

const legacy = applyProposalFieldDefaults([
  {
    id: 'info-currency',
    type: 'currency',
    label: 'Currency',
    fieldKey: 'currency',
    currencyCode: 'USD',
    placeholder: '0.00',
  },
  {
    id: 'pricing',
    type: 'pricingCriteria',
    label: 'Pricing Criteria',
    fieldKey: 'pricing_criteria',
  },
  {
    id: 'subtotal',
    type: 'number',
    label: 'Subtotal',
    fieldKey: 'subtotal',
  },
  {
    id: 'discount',
    type: 'number',
    label: 'Total Discount',
    fieldKey: 'total_discount',
  },
  {
    id: 'tax',
    type: 'number',
    label: 'Total Tax',
    fieldKey: 'total_tax',
  },
  {
    id: 'amount',
    type: 'number',
    label: 'Total Proposal Amount',
    fieldKey: 'total_proposal_amount',
    colSpan: 2,
  },
] as FormField[]);

assert.ok(!legacy.some((f) => f.fieldKey === 'subtotal'));
assert.ok(!legacy.some((f) => f.fieldKey === 'total_discount'));
assert.ok(!legacy.some((f) => f.fieldKey === 'total_tax'));
const patchedCurrency = legacy.find((f) => f.fieldKey === 'currency');
const patchedAmount = legacy.find((f) => f.fieldKey === 'total_proposal_amount');
const patchedToggle = legacy.find(
  (f) => f.fieldKey === 'include_pricing_criteria',
);
assert.equal(patchedCurrency?.currencyCodeOnly, true);
assert.equal(patchedCurrency?.placeholder, undefined);
assert.equal(patchedToggle?.defaultValue, 'true');
assert.equal(
  legacy.find((f) => f.type === 'pricingCriteria')?.showWhen?.[0]?.fieldId,
  patchedToggle?.id,
);
assert.equal(
  legacy.findIndex((f) => f.fieldKey === 'currency'),
  legacy.findIndex((f) => f.fieldKey === 'total_proposal_amount') - 1,
);
assert.equal(patchedAmount?.colSpan, 1);

console.log('default-proposal-fields.check.ts: ok');
