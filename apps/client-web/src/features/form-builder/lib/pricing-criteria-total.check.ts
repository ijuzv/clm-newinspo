/**
 * Run: pnpm exec tsx apps/client-web/src/features/form-builder/lib/pricing-criteria-total.check.ts
 */
import assert from 'node:assert/strict';
import { handleConditionalFormChange } from './form-conditions.js';
import {
  applyPricingAmountFromCriteria,
  isPricingCriteriaEnabled,
  pricingCriteriaGrandTotal,
} from './pricing-criteria-total.js';
import type { FormField } from './form-types.js';

assert.equal(
  pricingCriteriaGrandTotal({
    rows: [
      { id: '1', quantity: 2, unitPrice: 10 },
      { id: '2', quantity: 3, unitPrice: 5 },
    ],
  }),
  35,
);
assert.equal(pricingCriteriaGrandTotal({ rows: [] }), 0);

const fields = [
  {
    id: 'prp-include-pricing-criteria',
    type: 'toggle',
    label: 'Include pricing criteria?',
    fieldKey: 'include_pricing_criteria',
    defaultValue: 'false',
  },
  {
    id: 'prp-pricing-criteria',
    type: 'pricingCriteria',
    label: 'Pricing Criteria',
    fieldKey: 'pricing_criteria',
  },
  {
    id: 'prp-total-amount',
    type: 'number',
    label: 'Total Proposal Amount',
    fieldKey: 'total_proposal_amount',
  },
] as FormField[];

assert.equal(isPricingCriteriaEnabled(fields, {}), false);
assert.equal(
  isPricingCriteriaEnabled(fields, {
    'prp-include-pricing-criteria': 'true',
  }),
  true,
);
assert.equal(isPricingCriteriaEnabled([], {}), true);

const off = applyPricingAmountFromCriteria(fields, {
  'prp-include-pricing-criteria': 'false',
  'prp-pricing-criteria': { rows: [{ quantity: 2, unitPrice: 10 }] },
  'prp-total-amount': 99,
});
assert.equal(off['prp-total-amount'], 99);

const on = handleConditionalFormChange(
  fields,
  {
    'prp-include-pricing-criteria': 'true',
    'prp-total-amount': 0,
  },
  'prp-pricing-criteria',
  { rows: [{ quantity: 4, unitPrice: 12.5 }] },
);
assert.equal(on['prp-total-amount'], 50);

console.log('pricing-criteria-total.check.ts: ok');
