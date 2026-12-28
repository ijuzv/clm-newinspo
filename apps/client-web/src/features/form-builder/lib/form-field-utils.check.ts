/**
 * Run: pnpm exec tsx apps/client-web/src/features/form-builder/lib/form-field-utils.check.ts
 */
import assert from 'node:assert/strict';
import {
  parseJsonValue,
  payloadToFormValues,
} from './form-field-utils.js';
import type { FormField } from './form-types.js';

assert.deepEqual(parseJsonValue({ rows: [] }), { rows: [] });
assert.deepEqual(
  parseJsonValue('{"rows":[{"item":"A","quantity":1,"unitPrice":5}]}'),
  { rows: [{ item: 'A', quantity: 1, unitPrice: 5 }] },
);

const fields: FormField[] = [
  {
    id: 'prp-pricing-criteria',
    type: 'pricingCriteria',
    label: 'Pricing Criteria',
    fieldKey: 'pricing_criteria',
  },
];

const values = payloadToFormValues(fields, {
  pricing_criteria: JSON.stringify({
    rows: [{ id: '1', item: 'Widget', quantity: 2, unitPrice: 10 }],
  }),
});

assert.equal(typeof values['prp-pricing-criteria'], 'object');
assert.equal(
  (values['prp-pricing-criteria'] as { rows: unknown[] }).rows.length,
  1,
);

console.log('form-field-utils.check.ts: ok');
