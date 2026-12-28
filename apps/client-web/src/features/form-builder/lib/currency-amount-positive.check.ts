/**
 * Run: pnpm exec tsx apps/client-web/src/features/form-builder/lib/currency-amount-positive.check.ts
 */
import assert from 'node:assert/strict';
import {
  currencyAmountMustBePositive,
  maximumBudgetRangeErrorFieldId,
  type FormField,
} from './form-types.js';

const amountField = {
  id: 'budget',
  type: 'currency',
  label: 'Budget',
  currencyCode: 'USD',
} as FormField;

const codeOnly = {
  id: 'cur',
  type: 'currency',
  label: 'Currency',
  currencyCode: 'USD',
  currencyCodeOnly: true,
} as FormField;

const minBudget = {
  id: 'rfp-minimum-budget',
  type: 'number',
  label: 'Minimum Budget',
  fieldKey: 'minimum_budget',
} as FormField;

const maxBudget = {
  id: 'rfp-maximum-budget',
  type: 'number',
  label: 'Maximum Budget',
  fieldKey: 'maximum_budget',
} as FormField;

const plainNumber = {
  id: 'qty',
  type: 'number',
  label: 'Quantity',
  fieldKey: 'quantity',
} as FormField;

assert.equal(currencyAmountMustBePositive(amountField, undefined), true);
assert.equal(currencyAmountMustBePositive(amountField, ''), true);
assert.equal(
  currencyAmountMustBePositive(amountField, { currency: 'USD', amount: '0' }),
  false,
);
assert.equal(
  currencyAmountMustBePositive(amountField, { currency: 'USD', amount: '0.00' }),
  false,
);
assert.equal(
  currencyAmountMustBePositive(amountField, { currency: 'USD', amount: '1' }),
  true,
);
assert.equal(currencyAmountMustBePositive(codeOnly, 'USD'), true);

assert.equal(currencyAmountMustBePositive(minBudget, undefined), true);
assert.equal(currencyAmountMustBePositive(minBudget, ''), true);
assert.equal(currencyAmountMustBePositive(minBudget, '0'), false);
assert.equal(currencyAmountMustBePositive(minBudget, 0), false);
assert.equal(currencyAmountMustBePositive(minBudget, '100'), true);
assert.equal(currencyAmountMustBePositive(maxBudget, '0'), false);
assert.equal(currencyAmountMustBePositive(maxBudget, '50'), true);

// Non-budget numbers are not gated by this rule.
assert.equal(currencyAmountMustBePositive(plainNumber, '0'), true);

const pair = [minBudget, maxBudget];
assert.equal(
  maximumBudgetRangeErrorFieldId(pair, {
    'rfp-minimum-budget': '100',
    'rfp-maximum-budget': '50',
  }),
  'rfp-maximum-budget',
);
assert.equal(
  maximumBudgetRangeErrorFieldId(pair, {
    'rfp-minimum-budget': '100',
    'rfp-maximum-budget': '100',
  }),
  'rfp-maximum-budget',
);
assert.equal(
  maximumBudgetRangeErrorFieldId(pair, {
    'rfp-minimum-budget': '100',
    'rfp-maximum-budget': '150',
  }),
  null,
);
assert.equal(
  maximumBudgetRangeErrorFieldId(pair, {
    'rfp-minimum-budget': '100',
  }),
  null,
);

console.log('currency-amount-positive.check.ts: ok');
