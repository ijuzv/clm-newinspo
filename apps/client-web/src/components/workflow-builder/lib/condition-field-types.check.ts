/**
 * ponytail: field-type → operators / value kind for condition + preview controls.
 * Run: pnpm exec tsx apps/client-web/src/components/workflow-builder/lib/condition-field-types.check.ts
 */
import {
  conditionValueKind,
  defaultOperatorForField,
  operatorsForField,
  selectOptionsForField,
  valueInputType,
} from './condition-field-types.js';
import type { FormField } from '../../../features/form-builder/lib/form-types.js';

const textField = {
  id: '1',
  type: 'text',
  label: 'Company',
  fieldKey: 'company',
} satisfies FormField;

const numberField = {
  id: '2',
  type: 'currency',
  label: 'OMR',
  fieldKey: 'contract_value_omr',
} satisfies FormField;

const dateField = {
  id: '3',
  type: 'date',
  label: 'Effective date',
  fieldKey: 'effective_date',
} satisfies FormField;

const selectField = {
  id: '4',
  type: 'select',
  label: 'Approval type',
  fieldKey: 'approval_type',
  options: ['New MSA', 'Amendment', 'Deed of Novation'],
} satisfies FormField;

console.assert(
  conditionValueKind(textField) === 'text' &&
    defaultOperatorForField(textField) === 'equals' &&
    operatorsForField(textField).some((o) => o.value === 'contains') &&
    operatorsForField(textField).some((o) => o.value === 'starts_with') &&
    !operatorsForField(textField).some((o) => o.value === 'greater_than') &&
    !operatorsForField(textField).some((o) => o.value === 'before'),
  'Text fields should use string operators',
);

console.assert(
  conditionValueKind(numberField) === 'number' &&
    operatorsForField(numberField).some(
      (o) => o.value === 'greater_than_or_equal',
    ) &&
    !operatorsForField(numberField).some((o) => o.value === 'contains') &&
    !operatorsForField(numberField).some((o) => o.value === 'before'),
  'Number/currency fields should use numeric operators',
);

console.assert(
  conditionValueKind(dateField) === 'date' &&
    valueInputType(dateField) === 'date' &&
    operatorsForField(dateField).some((o) => o.value === 'before') &&
    operatorsForField(dateField).some((o) => o.value === 'after') &&
    !operatorsForField(dateField).some((o) => o.value === 'contains') &&
    !operatorsForField(dateField).some((o) => o.value === 'greater_than'),
  'Date fields should use before/after operators',
);

console.assert(
  conditionValueKind(selectField) === 'select' &&
    selectOptionsForField(selectField)
      .map((o) => o.value)
      .join('|') === 'New MSA|Amendment|Deed of Novation' &&
    !operatorsForField(selectField).some((o) => o.value === 'contains') &&
    !operatorsForField(selectField).some((o) => o.value === 'greater_than'),
  'Select fields should expose options and equals/not-equals operators',
);

console.log('condition-field-types.check: ok');
