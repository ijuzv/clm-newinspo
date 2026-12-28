import { normalizeFileRefs } from '../../../components/normalize-file-refs.js';
import { applyPricingAmountFromCriteria } from './pricing-criteria-total.js';
import {
  currencyAmount,
  currencyCodeFromValue,
} from './currency-codes.js';
import type {
  DateRangeValue,
  FieldType,
  FormField,
  PhoneValue,
} from './form-types.js';
import { isDecorativeField } from './form-types.js';
import {
  lookupCodeFromValue,
  lookupCodesFromValue,
  lookupIsMulti,
} from './lookup-presets.js';

export type RuleOperator =
  | 'equals'
  | 'notEquals'
  | 'contains'
  | 'notContains'
  | 'empty'
  | 'notEmpty'
  | 'greaterThan'
  | 'greaterOrEqual'
  | 'lessThan'
  | 'lessOrEqual';

export type DateRangePart = 'from' | 'to';

export interface FieldCondition {
  fieldId: string;
  /** Unset until the user picks an operator in the inspector. */
  operator?: RuleOperator;
  /** Compare value — not used for empty / notEmpty */
  value?: string;
  /**
   * Date-range only: which side to compare (`from` / `to`).
   * Ignored for every other field type.
   */
  rangePart?: DateRangePart;
}

export interface SetValueRule {
  id: string;
  when: FieldCondition[];
  value: string;
}

export const RULE_OPERATOR_LABELS: Record<RuleOperator, string> = {
  equals: 'equals',
  notEquals: 'does not equal',
  contains: 'contains',
  notContains: 'does not contain',
  empty: 'is empty',
  notEmpty: 'is not empty',
  greaterThan: 'is greater than',
  greaterOrEqual: 'is greater or equal',
  lessThan: 'is less than',
  lessOrEqual: 'is less or equal',
};

export const RULE_OPERATORS: RuleOperator[] = [
  'equals',
  'notEquals',
  'contains',
  'notContains',
  'empty',
  'notEmpty',
  'greaterThan',
  'greaterOrEqual',
  'lessThan',
  'lessOrEqual',
];

const EQ: RuleOperator[] = ['equals', 'notEquals', 'empty', 'notEmpty'];
const TEXT: RuleOperator[] = [
  'equals',
  'notEquals',
  'contains',
  'notContains',
  'empty',
  'notEmpty',
];
const NUMERIC: RuleOperator[] = [
  'equals',
  'notEquals',
  'empty',
  'notEmpty',
  'greaterThan',
  'greaterOrEqual',
  'lessThan',
  'lessOrEqual',
];
const MULTI: RuleOperator[] = [
  'contains',
  'notContains',
  'empty',
  'notEmpty',
];
const EMPTINESS: RuleOperator[] = ['empty', 'notEmpty'];

/** Operators that make sense for a condition source field's type. */
export function operatorsForSourceField(
  field: FormField | undefined,
): RuleOperator[] {
  if (!field) return [];
  const t: FieldType = field.type;
  if (t === 'checkbox' || t === 'terms' || t === 'toggle') {
    return ['equals', 'notEquals'];
  }
  if (
    t === 'number' ||
    t === 'percentage' ||
    (t === 'currency' && !field.currencyCodeOnly)
  ) {
    return NUMERIC;
  }
  if (
    t === 'date' ||
    t === 'datetime' ||
    t === 'timestamp' ||
    t === 'daterange'
  ) {
    return EQ;
  }
  if (t === 'multicheckbox' || t === 'multiselect' || lookupIsMulti(field)) {
    return MULTI;
  }
  if (t === 'file' || t === 'signature') {
    return EMPTINESS;
  }
  if (
    t === 'select' ||
    t === 'radio' ||
    t === 'currency' ||
    t === 'user' ||
    t === 'users' ||
    t === 'department' ||
    t === 'vendor' ||
    t === 'group' ||
    t === 'manager' ||
    t === 'role' ||
    t === 'roles' ||
    t === 'lookup' ||
    t === 'dynamicselect' ||
    t === 'approver' ||
    t === 'reviewer'
  ) {
    return EQ;
  }
  return TEXT;
}

/** Blank condition row — user must pick field + operator. */
export function emptyFieldCondition(): FieldCondition {
  return { fieldId: '', value: '' };
}

function conditionNeedsCompareValue(operator: RuleOperator | undefined): boolean {
  return !!operator && operator !== 'empty' && operator !== 'notEmpty';
}

/** True once a showWhen row is ready to affect visibility. */
export function isConditionComplete(
  condition: FieldCondition,
  fields: FormField[],
): boolean {
  if (!condition.fieldId || !condition.operator) return false;
  const source = fieldById(fields, condition.fieldId);
  if (source?.type === 'daterange' && !condition.rangePart) return false;
  if (
    conditionNeedsCompareValue(condition.operator) &&
    !(condition.value ?? '').trim()
  ) {
    return false;
  }
  return true;
}

function fieldById(fields: FormField[], id: string): FormField | undefined {
  return fields.find((f) => f.id === id);
}

function isMultiValueField(field: FormField | undefined): boolean {
  if (!field) return false;
  if (field.type === 'multicheckbox' || field.type === 'multiselect') return true;
  return lookupIsMulti(field);
}

/** Normalize a field value to a string for rule comparisons. */
export function valueToCompareString(
  field: FormField | undefined,
  value: unknown,
): string {
  if (value === undefined || value === null) return '';
  if (field?.type === 'file' || field?.type === 'signature') {
    return normalizeFileRefs(value).length > 0 ? '1' : '';
  }
  if (field?.type === 'checkbox' || field?.type === 'terms') {
    return value === true ? 'true' : 'false';
  }
  if (field?.type === 'currency') {
    if (field.currencyCodeOnly) {
      return currencyCodeFromValue(value, '').trim();
    }
    // Full currency is `{ currency, amount }` — compare on amount for numeric ops.
    return currencyAmount(value).trim();
  }
  if (isMultiValueField(field) && Array.isArray(value)) {
    return lookupCodesFromValue(value).join(',');
  }
  if (field?.type === 'phone') {
    const v = value as PhoneValue;
    return v?.number?.trim() ?? '';
  }
  // daterange without rangePart is handled in evaluateCondition
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'number') return String(value);
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return lookupCodesFromValue(value).join(',');
  // Object shaped like CurrencyValue without field metadata (e.g. defaultValue).
  if (typeof value === 'object' && value !== null && 'amount' in value) {
    return currencyAmount(value).trim();
  }
  const lookupCode = lookupCodeFromValue(value);
  if (lookupCode != null) return lookupCode;
  return '';
}

function toNumber(value: string): number {
  const n = Number(String(value).replace(/[^0-9.-]/g, ''));
  return Number.isFinite(n) ? n : 0;
}

function isOnOffField(field: FormField | undefined): boolean {
  return (
    field?.type === 'checkbox' ||
    field?.type === 'terms' ||
    field?.type === 'toggle'
  );
}

function isOnValue(value: unknown): boolean {
  return (
    value === true ||
    value === 'true' ||
    value === '1' ||
    value === 'yes' ||
    value === 'on'
  );
}

function dateRangePartValue(
  value: unknown,
  part: DateRangePart | undefined,
): string {
  if (!part) return '';
  const r = value as DateRangeValue | undefined;
  if (!r || typeof r !== 'object') return '';
  return String(r[part] ?? '').trim();
}

function rawFieldValue(
  source: FormField | undefined,
  fieldId: string,
  values: Record<string, unknown>,
): unknown {
  if (Object.prototype.hasOwnProperty.call(values, fieldId)) {
    return values[fieldId];
  }
  if (source?.fieldKey && Object.prototype.hasOwnProperty.call(values, source.fieldKey)) {
    return values[source.fieldKey];
  }
  return source?.defaultValue;
}

export function evaluateCondition(
  condition: FieldCondition,
  fields: FormField[],
  values: Record<string, unknown>,
): boolean {
  if (!condition.fieldId || !condition.operator) return false;
  const source = fieldById(fields, condition.fieldId);
  // Date range rules must pick Start or End; other types ignore rangePart.
  if (source?.type === 'daterange' && !condition.rangePart) return false;
  const raw = rawFieldValue(source, condition.fieldId, values);
  const str =
    source?.type === 'daterange'
      ? dateRangePartValue(raw, condition.rangePart)
      : valueToCompareString(source, raw);
  const compare = (condition.value ?? '').trim();

  switch (condition.operator) {
    case 'empty':
      return str.length === 0;
    case 'notEmpty':
      return str.length > 0;
    case 'equals':
      if (isOnOffField(source)) {
        return isOnValue(raw) === (compare === 'true');
      }
      return str === compare;
    case 'notEquals':
      if (isOnOffField(source)) {
        return isOnValue(raw) !== (compare === 'true');
      }
      return str !== compare;
    case 'contains':
      if (isMultiValueField(source)) {
        return lookupCodesFromValue(raw).includes(compare);
      }
      return str.includes(compare);
    case 'notContains':
      if (isMultiValueField(source)) {
        return !lookupCodesFromValue(raw).includes(compare);
      }
      return !str.includes(compare);
    case 'greaterThan':
      return toNumber(str) > toNumber(compare);
    case 'greaterOrEqual':
      return toNumber(str) >= toNumber(compare);
    case 'lessThan':
      return toNumber(str) < toNumber(compare);
    case 'lessOrEqual':
      return toNumber(str) <= toNumber(compare);
    default:
      return false;
  }
}

/** All conditions must pass (AND). Empty list = true. */
export function evaluateConditions(
  conditions: FieldCondition[] | undefined,
  fields: FormField[],
  values: Record<string, unknown>,
): boolean {
  if (!conditions?.length) return true;
  return conditions.every((c) => evaluateCondition(c, fields, values));
}

/** Field is visible when showWhen is unset, or when all showWhen conditions pass. */
export function isFieldVisible(
  field: FormField,
  fields: FormField[],
  values: Record<string, unknown>,
): boolean {
  if (isDecorativeField(field.type) && !field.showWhen?.length) return true;
  if (!field.showWhen?.length) return true;
  const complete = field.showWhen.filter((c) =>
    isConditionComplete(c, fields),
  );
  // ponytail: incomplete rows stay visible while configuring in the inspector
  if (!complete.length) return true;
  return complete.every((c) => evaluateCondition(c, fields, values));
}

export function getVisibleFields(
  fields: FormField[],
  values: Record<string, unknown>,
): FormField[] {
  return fields.filter((f) => isFieldVisible(f, fields, values));
}

/** Fields that can drive conditions (inputs with values). */
export function getConditionSourceFields(
  fields: FormField[],
  excludeId?: string,
): FormField[] {
  return fields.filter(
    (f) =>
      f.id !== excludeId &&
      !isDecorativeField(f.type) &&
      f.type !== 'button',
  );
}

function parseSetValue(field: FormField, ruleValue: string): unknown {
  if (field.type === 'checkbox' || field.type === 'terms') {
    return ruleValue === 'true';
  }
  if (field.type === 'toggle') {
    return ruleValue === 'true' ? 'true' : 'false';
  }
  if (field.type === 'number' || field.type === 'currency') {
    const n = Number(ruleValue);
    if (field.type === 'currency') {
      if (field.currencyCodeOnly) {
        return ruleValue.trim() || (field.currencyCode ?? 'USD');
      }
      return Number.isFinite(n)
        ? { currency: field.currencyCode ?? 'USD', amount: String(n) }
        : { currency: field.currencyCode ?? 'USD', amount: ruleValue };
    }
    return Number.isFinite(n) ? n : ruleValue;
  }
  if (isMultiValueField(field)) {
    return ruleValue
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return ruleValue;
}

/** Apply setValueWhen rules after a value change. First matching rule per field wins. */
export function applySetValueRules(
  fields: FormField[],
  values: Record<string, unknown>,
): Record<string, unknown> {
  let next = { ...values };

  for (const field of fields) {
    if (!field.setValueWhen?.length) continue;

    for (const rule of field.setValueWhen) {
      if (!evaluateConditions(rule.when, fields, next)) continue;
      const parsed = parseSetValue(field, rule.value);
      if (next[field.id] !== parsed) {
        next = { ...next, [field.id]: parsed };
      }
      break;
    }
  }

  return next;
}

/** Remove values for fields that are currently hidden. */
export function stripHiddenFieldValues(
  fields: FormField[],
  values: Record<string, unknown>,
): Record<string, unknown> {
  const next = { ...values };
  for (const field of fields) {
    if (isDecorativeField(field.type)) continue;
    if (!isFieldVisible(field, fields, values)) {
      delete next[field.id];
    }
  }
  return next;
}

function findFieldByKey(
  fields: FormField[],
  fieldKey: string,
): FormField | undefined {
  return fields.find((f) => (f.fieldKey ?? f.id) === fieldKey);
}

/** Clear configured dependent fieldKeys when a source field's value changes. */
export function applyClearFieldKeysOnChange(
  fields: FormField[],
  values: Record<string, unknown>,
  changedFieldId: string,
  previousValues: Record<string, unknown>,
): Record<string, unknown> {
  const changed = fields.find((f) => f.id === changedFieldId);
  if (!changed?.clearFieldKeysOnChange?.length) return values;

  const prev =
    previousValues[changedFieldId] ??
    (changed.fieldKey ? previousValues[changed.fieldKey] : undefined);
  const nextVal =
    values[changedFieldId] ??
    (changed.fieldKey ? values[changed.fieldKey] : undefined);
  if (prev === nextVal) return values;

  let next = { ...values };
  for (const key of changed.clearFieldKeysOnChange) {
    const dep = findFieldByKey(fields, key);
    if (!dep) continue;
    next[dep.id] = '';
    if (dep.fieldKey) next[dep.fieldKey] = '';
  }
  return next;
}

/** Full change handler: update source, apply value rules, strip hidden values. */
export function handleConditionalFormChange(
  fields: FormField[],
  values: Record<string, unknown>,
  fieldId: string,
  newValue: unknown,
): Record<string, unknown> {
  let next = { ...values, [fieldId]: newValue };
  next = applyClearFieldKeysOnChange(fields, next, fieldId, values);
  next = applySetValueRules(fields, next);
  next = applyPricingAmountFromCriteria(fields, next);
  next = stripHiddenFieldValues(fields, next);
  return next;
}
