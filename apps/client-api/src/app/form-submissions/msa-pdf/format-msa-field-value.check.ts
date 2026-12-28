import {
  formatMsaFieldValue,
  MSA_EMPTY_VALUE,
  type MsaPdfFieldMeta,
} from './format-msa-field-value.js';

function assert(cond: boolean, msg: string): void {
  if (!cond) throw new Error(msg);
}

assert(
  formatMsaFieldValue(
    { key: 'budget', label: 'Budget', type: 'currency', currencyCode: 'USD' },
    { amount: '1000', currency: 'USD' },
  ) === '$1000 USD',
  'currency payload',
);

assert(
  formatMsaFieldValue(
    { key: 'budget', label: 'Budget', type: 'currency', currencyCode: 'USD' },
    null,
    { amount: '250', currency: 'AED' },
  ) === '250 AED',
  'currency budget fallback',
);

assert(
  formatMsaFieldValue(
    { key: 'x', label: 'X', type: 'text' },
    '',
  ) === MSA_EMPTY_VALUE,
  'empty text',
);

assert(
  formatMsaFieldValue(
    { key: 'p', label: 'Phone', type: 'phone' },
    { dialCode: '+1', number: '5551234' },
  ) === '+1 5551234',
  'phone',
);

const selectField: MsaPdfFieldMeta = {
  key: 'status',
  label: 'Status',
  type: 'select',
  options: [
    { id: 'opt1', optionValue: 'Open' },
    { id: 'opt2', optionValue: 'Closed' },
  ],
};
assert(
  formatMsaFieldValue(selectField, 'opt1') === 'Open',
  'select option label',
);

console.log('format-msa-field-value.check: ok');
