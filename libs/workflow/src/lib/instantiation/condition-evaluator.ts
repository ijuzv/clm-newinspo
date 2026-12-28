import {
  BUSINESS_CONDITION_OPERATOR,
  CONDITION_MATCH,
} from '../constants/status.js';
import type { BusinessConditionInput, FormFieldValue } from './types.js';

function toTime(value: Date | string | null | undefined): number | null {
  if (value == null || value === '') return null;
  const t = value instanceof Date ? value.getTime() : Date.parse(String(value));
  return Number.isFinite(t) ? t : null;
}

function fieldValue(
  values: FormFieldValue[],
  fieldId: string,
): FormFieldValue | undefined {
  return values.find((v) => v.fieldId === fieldId);
}

function hasMeaningfulValue(actual: FormFieldValue | undefined): boolean {
  if (!actual) return false;
  if (actual.valueNum != null && Number.isFinite(actual.valueNum)) return true;
  if (actual.valueBool != null) return true;
  if (toTime(actual.valueDate) != null) return true;
  if ((actual.valueText?.trim() ?? '') !== '') return true;
  return false;
}

/**
 * Evaluate one workflowBusinessConditions row against form submission values.
 * Missing / unusable values → condition fails (except `missing` / `exists`).
 */
export function evaluateBusinessCondition(
  condition: BusinessConditionInput,
  fieldValues: FormFieldValue[],
): boolean {
  if (condition.isActive === false) return true;

  const op = condition.operatorType;
  const actual = fieldValue(fieldValues, condition.formTemplateFieldId);

  if (op === BUSINESS_CONDITION_OPERATOR.MISSING) {
    return !hasMeaningfulValue(actual);
  }
  if (op === BUSINESS_CONDITION_OPERATOR.EXISTS) {
    return hasMeaningfulValue(actual);
  }

  if (!actual) return false;

  const num = actual.valueNum;
  const text = actual.valueText?.trim() ?? '';
  const dateMs = toTime(actual.valueDate);
  const expectedText =
    condition.fieldValueText != null
      ? String(condition.fieldValueText).trim()
      : '';

  switch (op) {
    case BUSINESS_CONDITION_OPERATOR.EQUALS: {
      if (condition.fieldDateValue != null) {
        const expected = toTime(condition.fieldDateValue);
        return expected != null && dateMs != null && expected === dateMs;
      }
      if (condition.fieldValueFrom != null) {
        return num != null && num === condition.fieldValueFrom;
      }
      if (condition.fieldValueText != null) {
        return text.toLowerCase() === expectedText.toLowerCase();
      }
      return false;
    }
    case BUSINESS_CONDITION_OPERATOR.NOT_EQUALS: {
      if (condition.fieldDateValue != null) {
        const expected = toTime(condition.fieldDateValue);
        return expected != null && dateMs != null && expected !== dateMs;
      }
      if (condition.fieldValueFrom != null) {
        return num != null && num !== condition.fieldValueFrom;
      }
      if (condition.fieldValueText != null) {
        return text.toLowerCase() !== expectedText.toLowerCase();
      }
      return false;
    }
    case BUSINESS_CONDITION_OPERATOR.LESS_THAN: {
      if (condition.fieldDateValue != null) {
        const expected = toTime(condition.fieldDateValue);
        return expected != null && dateMs != null && dateMs < expected;
      }
      if (condition.fieldValueFrom != null) {
        return num != null && num < condition.fieldValueFrom;
      }
      return false;
    }
    case BUSINESS_CONDITION_OPERATOR.LESS_THAN_EQUALS: {
      if (condition.fieldDateValue != null) {
        const expected = toTime(condition.fieldDateValue);
        return expected != null && dateMs != null && dateMs <= expected;
      }
      if (condition.fieldValueFrom != null) {
        return num != null && num <= condition.fieldValueFrom;
      }
      return false;
    }
    case BUSINESS_CONDITION_OPERATOR.GREATER_THAN: {
      if (condition.fieldDateValue != null) {
        const expected = toTime(condition.fieldDateValue);
        return expected != null && dateMs != null && dateMs > expected;
      }
      if (condition.fieldValueFrom != null) {
        return num != null && num > condition.fieldValueFrom;
      }
      return false;
    }
    case BUSINESS_CONDITION_OPERATOR.GREATER_THAN_EQUALS: {
      if (condition.fieldDateValue != null) {
        const expected = toTime(condition.fieldDateValue);
        return expected != null && dateMs != null && dateMs >= expected;
      }
      if (condition.fieldValueFrom != null) {
        return num != null && num >= condition.fieldValueFrom;
      }
      return false;
    }
    case BUSINESS_CONDITION_OPERATOR.CONTAINS: {
      if (!expectedText) return false;
      return text.toLowerCase().includes(expectedText.toLowerCase());
    }
    case BUSINESS_CONDITION_OPERATOR.NOT_CONTAINS: {
      if (!expectedText) return false;
      return !text.toLowerCase().includes(expectedText.toLowerCase());
    }
    default:
      return false;
  }
}

/**
 * Evaluate level include conditions at form submit / instantiate.
 *
 * - No active conditions → always include (mandatory level).
 * - conditionMatch `all` (default) → AND (every must pass).
 * - conditionMatch `any` → OR (at least one must pass).
 */
export function evaluateLevelConditions(
  conditions: BusinessConditionInput[] | undefined,
  fieldValues: FormFieldValue[],
  conditionMatch?: string | null,
): boolean {
  const active = (conditions ?? []).filter((c) => c.isActive !== false);
  if (!active.length) return true;

  const match =
    conditionMatch === CONDITION_MATCH.ANY
      ? CONDITION_MATCH.ANY
      : CONDITION_MATCH.ALL;

  if (match === CONDITION_MATCH.ANY) {
    return active.some((c) => evaluateBusinessCondition(c, fieldValues));
  }
  return active.every((c) => evaluateBusinessCondition(c, fieldValues));
}
