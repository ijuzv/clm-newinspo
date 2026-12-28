import type { RuleOperator } from '@clm/workflow';
import type {
  FieldType,
  FormField,
} from '../../../features/form-builder/lib/form-types.js';

export type ConditionValueKind = 'text' | 'number' | 'date' | 'select' | 'none';

export type ConditionOperatorOption = {
  value: RuleOperator;
  labelKey: string;
};

const TEXT_OPERATORS: ConditionOperatorOption[] = [
  { value: 'equals', labelKey: 'opEquals' },
  { value: 'not_equals', labelKey: 'opNotEquals' },
  { value: 'contains', labelKey: 'opContains' },
  { value: 'not_contains', labelKey: 'opNotContains' },
  { value: 'starts_with', labelKey: 'opStartsWith' },
  { value: 'ends_with', labelKey: 'opEndsWith' },
  { value: 'missing', labelKey: 'opMissing' },
  { value: 'exists', labelKey: 'opExists' },
];

const NUMBER_OPERATORS: ConditionOperatorOption[] = [
  { value: 'equals', labelKey: 'opEquals' },
  { value: 'not_equals', labelKey: 'opNotEquals' },
  { value: 'greater_than', labelKey: 'opGt' },
  { value: 'greater_than_or_equal', labelKey: 'opGte' },
  { value: 'less_than', labelKey: 'opLt' },
  { value: 'less_than_or_equal', labelKey: 'opLte' },
  { value: 'missing', labelKey: 'opMissing' },
  { value: 'exists', labelKey: 'opExists' },
];

const DATE_OPERATORS: ConditionOperatorOption[] = [
  { value: 'equals', labelKey: 'opEquals' },
  { value: 'not_equals', labelKey: 'opNotEquals' },
  { value: 'before', labelKey: 'opBefore' },
  { value: 'after', labelKey: 'opAfter' },
  { value: 'missing', labelKey: 'opMissing' },
  { value: 'exists', labelKey: 'opExists' },
];

const SELECT_OPERATORS: ConditionOperatorOption[] = [
  { value: 'equals', labelKey: 'opEquals' },
  { value: 'not_equals', labelKey: 'opNotEquals' },
  { value: 'missing', labelKey: 'opMissing' },
  { value: 'exists', labelKey: 'opExists' },
];

const NUMBER_TYPES = new Set<FieldType>(['number', 'currency', 'percentage']);

const DATE_TYPES = new Set<FieldType>([
  'date',
  'datetime',
  'timestamp',
  'daterange',
]);

const SELECT_TYPES = new Set<FieldType>([
  'select',
  'radio',
  'multiselect',
  'multicheckbox',
  'department',
  'vendor',
  'lookup',
  'dynamicselect',
]);

export function conditionValueKind(
  field: FormField | undefined,
): ConditionValueKind {
  if (!field) return 'text';
  if (NUMBER_TYPES.has(field.type)) return 'number';
  if (DATE_TYPES.has(field.type)) return 'date';
  if (SELECT_TYPES.has(field.type)) return 'select';
  return 'text';
}

export function operatorsForField(
  field: FormField | undefined,
): ConditionOperatorOption[] {
  const kind = conditionValueKind(field);
  if (kind === 'number') return NUMBER_OPERATORS;
  if (kind === 'date') return DATE_OPERATORS;
  if (kind === 'select') return SELECT_OPERATORS;
  return TEXT_OPERATORS;
}

export function defaultOperatorForField(
  field: FormField | undefined,
): RuleOperator {
  return operatorsForField(field)[0]?.value ?? 'equals';
}

export function operatorNeedsValue(operator: RuleOperator): boolean {
  return operator !== 'missing' && operator !== 'exists';
}

/** Options from select/radio fields — optionItems preferred, then legacy options. */
export function selectOptionsForField(
  field: FormField | undefined,
): { label: string; value: string }[] {
  if (!field) return [];
  if (field.optionItems?.length) {
    return field.optionItems.map((item) => ({
      label: item.label || item.value,
      value: item.value,
    }));
  }
  return (field.options ?? []).map((option) => ({
    label: option,
    value: option,
  }));
}

export function coerceRuleValue(
  field: FormField | undefined,
  raw: string,
): string | number {
  if (conditionValueKind(field) !== 'number') return raw;
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : raw;
}

export function sampleInputKind(
  field: FormField | undefined,
): Exclude<ConditionValueKind, 'none'> {
  const kind = conditionValueKind(field);
  return kind === 'none' ? 'text' : kind;
}

export function valueInputType(
  field: FormField | undefined,
): 'text' | 'number' | 'date' | 'datetime-local' {
  const kind = conditionValueKind(field);
  if (kind === 'number') return 'number';
  if (kind === 'date') {
    return field?.type === 'datetime' || field?.type === 'timestamp'
      ? 'datetime-local'
      : 'date';
  }
  return 'text';
}
