/**
 * Run: pnpm exec tsx apps/client-api/src/app/rfp/detail/pricing-criteria-detail.check.ts
 */
import assert from 'node:assert/strict';
import { buildPricingCriteriaDetail } from './pricing-criteria-detail.js';

assert.deepEqual(
  buildPricingCriteriaDetail({
    showPricingCriteria: false,
    pricingFieldValue: { rows: [{ quantity: 1, unitPrice: 10 }] },
  }),
  {},
);

assert.deepEqual(
  buildPricingCriteriaDetail({
    showPricingCriteria: null,
    pricingFieldValue: { rows: [{ quantity: 1, unitPrice: 10 }] },
  }),
  {},
);

const filled = buildPricingCriteriaDetail({
  showPricingCriteria: true,
  pricingFieldValue: {
    rows: [
      { description: 'Item A', quantity: 2, unitPrice: 1500 },
      { description: 'Item B', quantity: 1, unitPrice: 500 },
    ],
  },
});
assert.equal('rows' in filled, true);
if ('rows' in filled) {
  assert.equal(filled.rows.length, 2);
  assert.equal(filled.rows[0]?.lineTotal, 3000);
  assert.equal(filled.rows[1]?.lineTotal, 500);
  assert.equal(filled.grandTotal, 3500);
}

const fromJson = buildPricingCriteriaDetail({
  showPricingCriteria: true,
  pricingFieldValue: JSON.stringify({
    rows: [{ description: 'X', quantity: 3, unitPrice: 10 }],
  }),
});
assert.equal('grandTotal' in fromJson && fromJson.grandTotal, 30);

console.log('pricing-criteria-detail.check.ts: ok');
