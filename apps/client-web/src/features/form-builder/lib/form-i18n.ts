import type { TFunction } from 'i18next';
import {
  FIELD_TYPE_LABELS,
  type FieldType,
} from './form-types.js';
import {
  RULE_OPERATOR_LABELS,
  type RuleOperator,
} from './form-conditions.js';

/** Resolve field-type chrome label for the active language. */
export function fieldTypeLabel(t: TFunction, type: FieldType): string {
  return t(`formBuilder:fieldTypes.${type}`, {
    defaultValue: FIELD_TYPE_LABELS[type],
  });
}

/** Resolve condition operator label for the active language. */
export function ruleOperatorLabel(t: TFunction, op: RuleOperator): string {
  return t(`formBuilder:operators.${op}`, {
    defaultValue: RULE_OPERATOR_LABELS[op],
  });
}
