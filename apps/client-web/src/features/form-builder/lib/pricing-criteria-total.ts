import { parseJsonValue } from './form-field-utils.js';
import type { FormField } from './form-types.js';

export const REMOVED_PRICING_FIELD_KEYS = new Set([
  'subtotal',
  'total_discount',
  'total_tax',
]);

function toNumber(value: unknown): number {
  if (value === '' || value == null) return 0;
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function isOn(value: unknown): boolean {
  return value === true || value === 'true' || value === '1' || value === 'yes' || value === 'on';
}

/** Line total is qty × unit price (discount/tax/unit were removed). */
export function pricingCriteriaGrandTotal(value: unknown): number {
  const parsed = parseJsonValue(value);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return 0;
  value = parsed;
  const rows = (value as { rows?: unknown }).rows;
  if (!Array.isArray(rows)) return 0;
  return rows.reduce((sum, row) => {
    if (!row || typeof row !== 'object' || Array.isArray(row)) return sum;
    const rec = row as { quantity?: unknown; unitPrice?: unknown };
    return sum + toNumber(rec.quantity) * toNumber(rec.unitPrice);
  }, 0);
}

export function isPricingCriteriaEnabled(
  fields: FormField[],
  values: Record<string, unknown>,
): boolean {
  const toggle = fields.find((f) => f.fieldKey === 'include_pricing_criteria');
  // DB column `showPricingCriteria` defaults TRUE when the form has no toggle.
  if (!toggle) return true;
  const raw =
    values[toggle.id] ??
    (toggle.fieldKey ? values[toggle.fieldKey] : undefined) ??
    toggle.defaultValue;
  return isOn(raw);
}

export function applyPricingAmountFromCriteria(
  fields: FormField[],
  values: Record<string, unknown>,
): Record<string, unknown> {
  if (!isPricingCriteriaEnabled(fields, values)) return values;
  const pricing = fields.find((f) => f.type === 'pricingCriteria');
  const amount = fields.find((f) => f.fieldKey === 'total_proposal_amount');
  if (!pricing || !amount) return values;
  const total = pricingCriteriaGrandTotal(values[pricing.id]);
  if (values[amount.id] === total) return values;
  return { ...values, [amount.id]: total };
}
