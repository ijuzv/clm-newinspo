/**
 * Run: pnpm exec tsx apps/client-web/src/features/form-builder/lib/currency-code-only.check.ts
 */
import assert from 'node:assert/strict';
import { currencyCodeFromValue } from './currency-codes.js';
import { formatSubmissionFieldValue } from './form-field-utils.js';
import { isFieldFilled, type FormField } from './form-types.js';

const codeOnly = {
  id: 'c1',
  type: 'currency',
  label: 'Currency',
  currencyCode: 'USD',
  currencyCodeOnly: true,
} as FormField;

assert.equal(currencyCodeFromValue('EUR'), 'EUR');
assert.equal(currencyCodeFromValue({ currency: 'OMR', amount: '1' }), 'OMR');
assert.equal(isFieldFilled(codeOnly, 'AED'), true);
assert.equal(isFieldFilled(codeOnly, ''), false);
assert.equal(isFieldFilled(codeOnly, undefined), true);
assert.equal(isFieldFilled(codeOnly, { currency: 'SAR' }), true);
assert.equal(
  formatSubmissionFieldValue(codeOnly, 'USD'),
  'USD',
);

console.log('currency-code-only.check.ts: ok');
