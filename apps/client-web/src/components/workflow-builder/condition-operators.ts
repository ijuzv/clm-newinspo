import type { FormField } from '../../features/form-builder/lib/form-types.js';

export type FieldValueKind = 'text' | 'number' | 'date';

const NUMBER_TYPES = new Set<FormField['type']>([
  'number',
  'currency',
  'percentage',
]);
const DATE_TYPES = new Set<FormField['type']>([
  'date',
  'datetime',
  'timestamp',
  'daterange',
]);

/** Value shape driving which operators/value-input a rule field gets. */
export function fieldValueKind(
  type: FormField['type'] | undefined,
): FieldValueKind {
  if (type && NUMBER_TYPES.has(type)) return 'number';
  if (type && DATE_TYPES.has(type)) return 'date';
  return 'text';
}

export const FORM_OPERATORS = [
  { value: 'equals', labelKey: 'opEquals' },
  { value: 'not_equals', labelKey: 'opNotEquals' },
  { value: 'greater_than', labelKey: 'opGt' },
  { value: 'greater_than_or_equal', labelKey: 'opGte' },
  { value: 'less_than', labelKey: 'opLt' },
  { value: 'less_than_or_equal', labelKey: 'opLte' },
  { value: 'contains', labelKey: 'opContains' },
  { value: 'not_contains', labelKey: 'opNotContains' },
  { value: 'missing', labelKey: 'opMissing' },
  { value: 'exists', labelKey: 'opExists' },
] as const;

type FormOperator = (typeof FORM_OPERATORS)[number]['value'];

const OPERATORS_BY_KIND: Record<FieldValueKind, readonly FormOperator[]> = {
  text: [
    'equals',
    'not_equals',
    'contains',
    'not_contains',
    'missing',
    'exists',
  ],
  number: [
    'equals',
    'not_equals',
    'greater_than',
    'greater_than_or_equal',
    'less_than',
    'less_than_or_equal',
    'missing',
    'exists',
  ],
  // daterange uses a single date picker (compared against the range start) — same operator set as date.
  date: [
    'equals',
    'not_equals',
    'greater_than',
    'greater_than_or_equal',
    'less_than',
    'less_than_or_equal',
    'missing',
    'exists',
  ],
};

export function operatorsForKind(kind: FieldValueKind) {
  const allowed = OPERATORS_BY_KIND[kind];
  return FORM_OPERATORS.filter((o) => allowed.includes(o.value));
}

export function isOperatorAllowed(
  kind: FieldValueKind,
  operator: string,
): boolean {
  return OPERATORS_BY_KIND[kind].includes(operator as FormOperator);
}
