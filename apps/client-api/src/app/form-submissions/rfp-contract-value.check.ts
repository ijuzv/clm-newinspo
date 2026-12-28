import assert from 'node:assert/strict';
import { rfpContractValue } from './rfp-contract-value.js';

const budget = { amount: '1000', currency: 'SAR' };

assert.deepEqual(rfpContractValue({ amount: '1500', currency: 'USD' }, budget), {
  amount: '1500',
  currency: 'SAR',
});
assert.deepEqual(rfpContractValue({ amount: 250 }, budget), { amount: '250', currency: 'SAR' });
assert.deepEqual(rfpContractValue(undefined, budget), budget);
assert.deepEqual(rfpContractValue({ amount: '' }, budget), budget);
assert.deepEqual(rfpContractValue({ amount: '-5' }, budget), budget);
assert.deepEqual(rfpContractValue({ amount: 'abc' }, budget), budget);

console.log('rfp-contract-value checks passed');
