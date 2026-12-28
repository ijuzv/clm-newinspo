/**
 * Run: pnpm exec tsx apps/client-web/src/features/form-builder/lib/form-conditions.check.ts
 */
import assert from 'node:assert/strict';
import {
  evaluateCondition,
  getConditionSourceFields,
  handleConditionalFormChange,
  isFieldVisible,
  operatorsForSourceField,
  valueToCompareString,
} from './form-conditions.js';
import type { FormField } from './form-types.js';

const currency: FormField = {
  id: 'cur-1',
  type: 'currency',
  label: 'Amount',
  currencyCode: 'USD',
};

const number: FormField = {
  id: 'num-1',
  type: 'number',
  label: 'Qty',
  showWhen: [{ fieldId: 'cur-1', operator: 'greaterThan', value: '1' }],
};

const toggle: FormField = {
  id: 'tog-1',
  type: 'toggle',
  label: 'On',
};

const text: FormField = {
  id: 'txt-1',
  type: 'text',
  label: 'Note',
  showWhen: [{ fieldId: 'tog-1', operator: 'equals', value: 'true' }],
};

const phone: FormField = {
  id: 'ph-1',
  type: 'phone',
  label: 'Phone',
};

const multi: FormField = {
  id: 'mc-1',
  type: 'multicheckbox',
  label: 'Opts',
  options: 'a\nb\nc',
};

const file: FormField = {
  id: 'file-1',
  type: 'file',
  label: 'Upload',
  showWhen: [{ fieldId: 'tog-1', operator: 'equals', value: 'true' }],
};

const fields = [currency, number, toggle, text, phone, multi, file];

assert.equal(
  valueToCompareString(currency, { currency: 'USD', amount: '5.50' }),
  '5.50',
  'currency object compares on amount',
);

assert.equal(
  evaluateCondition(
    { fieldId: 'cur-1', operator: 'greaterThan', value: '1' },
    fields,
    { 'cur-1': { currency: 'USD', amount: '5' } },
  ),
  true,
  'currency 5 > 1',
);

assert.equal(
  evaluateCondition(
    { fieldId: 'cur-1', operator: 'greaterThan', value: '1' },
    fields,
    { 'cur-1': { currency: 'USD', amount: '1' } },
  ),
  false,
  'currency 1 is not > 1',
);

assert.equal(
  isFieldVisible(number, fields, {
    'cur-1': { currency: 'OMR', amount: '0.5' },
  }),
  false,
  'number hidden when currency <= 1',
);

assert.equal(
  isFieldVisible(number, fields, {
    'cur-1': { currency: 'OMR', amount: '2' },
  }),
  true,
  'number shown when currency > 1',
);

const after = handleConditionalFormChange(
  fields,
  {},
  'cur-1',
  { currency: 'USD', amount: '10' },
);
assert.equal(
  isFieldVisible(number, fields, after),
  true,
  'change handler keeps currency and shows dependent',
);
assert.deepEqual(after['cur-1'], { currency: 'USD', amount: '10' });

const afterLow = handleConditionalFormChange(
  fields,
  { 'num-1': 42, 'cur-1': { currency: 'USD', amount: '10' } },
  'cur-1',
  { currency: 'USD', amount: '0' },
);
assert.equal(
  Object.prototype.hasOwnProperty.call(afterLow, 'num-1'),
  false,
  'hidden number value stripped when currency drops',
);

assert.equal(
  evaluateCondition(
    { fieldId: 'tog-1', operator: 'equals', value: 'true' },
    fields,
    { 'tog-1': 'true' },
  ),
  true,
  'toggle string true equals',
);

assert.equal(
  evaluateCondition(
    { fieldId: 'ph-1', operator: 'notEmpty', value: '' },
    fields,
    { 'ph-1': { iso: 'US', dialCode: '+1', number: '555' } },
  ),
  true,
  'phone notEmpty uses number',
);

assert.equal(
  evaluateCondition(
    { fieldId: 'mc-1', operator: 'contains', value: 'b' },
    fields,
    { 'mc-1': [{ code: 'a' }, { code: 'b' }] },
  ),
  true,
  'multicheckbox contains lookup codes',
);

assert.equal(
  valueToCompareString(
    { ...currency, currencyCodeOnly: true },
    { currency: 'AED', amount: '9' },
  ),
  'AED',
  'code-only currency compares on code',
);

assert.equal(
  evaluateCondition({ fieldId: '', operator: 'equals', value: 'x' }, fields, {}),
  false,
  'incomplete condition (no field) is false',
);

assert.equal(
  isFieldVisible(
    {
      id: 'draft-1',
      type: 'text',
      label: 'Draft',
      showWhen: [{ fieldId: '', value: '' }],
    },
    fields,
    {},
  ),
  true,
  'incomplete showWhen keeps field visible while editing',
);

assert.equal(
  isFieldVisible(number, fields, { 'cur-1': { currency: 'USD', amount: '0' } }),
  false,
  'complete showWhen hides when condition fails',
);

assert.equal(
  evaluateCondition({ fieldId: 'tog-1', value: 'true' }, fields, {
    'tog-1': 'true',
  }),
  false,
  'incomplete condition (no operator) is false',
);

assert.ok(
  operatorsForSourceField(number).includes('greaterThan'),
  'number gets numeric operators',
);
assert.equal(
  operatorsForSourceField(number).includes('contains'),
  false,
  'number does not get contains',
);
assert.equal(
  operatorsForSourceField(text).includes('greaterThan'),
  false,
  'text does not get greaterThan',
);
assert.deepEqual(
  operatorsForSourceField({ id: 'd1', type: 'date', label: 'Date' }),
  ['equals', 'notEquals', 'empty', 'notEmpty'],
  'date gets equality/emptiness only',
);
assert.deepEqual(operatorsForSourceField(file), ['empty', 'notEmpty']);

const dateRange: FormField = {
  id: 'dr-1',
  type: 'daterange',
  label: 'Dates',
  startLabel: 'Start',
  endLabel: 'End',
};

assert.equal(
  evaluateCondition(
    { fieldId: 'dr-1', operator: 'notEmpty' },
    [...fields, dateRange],
    { 'dr-1': { from: '2026-01-01', to: '2026-02-01' } },
  ),
  false,
  'daterange without rangePart is incomplete',
);

assert.equal(
  evaluateCondition(
    { fieldId: 'dr-1', operator: 'notEmpty', rangePart: 'from' },
    [...fields, dateRange],
    { 'dr-1': { from: '2026-01-01', to: '' } },
  ),
  true,
  'daterange start notEmpty when from set',
);

assert.equal(
  evaluateCondition(
    { fieldId: 'dr-1', operator: 'empty', rangePart: 'to' },
    [...fields, dateRange],
    { 'dr-1': { from: '2026-01-01', to: '' } },
  ),
  true,
  'daterange end empty when to blank',
);

assert.equal(
  evaluateCondition(
    {
      fieldId: 'dr-1',
      operator: 'equals',
      rangePart: 'to',
      value: '2026-12-31',
    },
    [...fields, dateRange],
    { 'dr-1': { from: '2026-01-01', to: '2026-12-31' } },
  ),
  true,
  'daterange end equals specific day',
);

assert.equal(
  evaluateCondition(
    {
      fieldId: 'dr-1',
      operator: 'equals',
      rangePart: 'from',
      value: '2026-12-31',
    },
    [...fields, dateRange],
    { 'dr-1': { from: '2026-01-01', to: '2026-12-31' } },
  ),
  false,
  'daterange start does not match end value',
);

assert.ok(
  getConditionSourceFields(fields, 'txt-1').some((f) => f.id === 'file-1'),
  'file fields are valid condition sources',
);

assert.equal(
  isFieldVisible(file, fields, { 'tog-1': 'false' }),
  false,
  'file hidden when toggle off',
);
assert.equal(
  isFieldVisible(file, fields, { 'tog-1': 'true' }),
  true,
  'file shown when toggle on',
);
assert.equal(
  evaluateCondition(
    { fieldId: 'file-1', operator: 'notEmpty' },
    fields,
    {
      'file-1': [
        { path: '/uploads/a.pdf', name: 'a.pdf', size: 1, type: 'application/pdf' },
      ],
    },
  ),
  true,
  'file notEmpty when refs present',
);
assert.equal(
  evaluateCondition(
    { fieldId: 'file-1', operator: 'empty' },
    fields,
    { 'file-1': [] },
  ),
  true,
  'file empty when no refs',
);

console.log('form-conditions.check.ts: ok');
