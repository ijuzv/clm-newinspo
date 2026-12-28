import { getFieldPayloadKey } from './form-field-utils.js';
import { currencyAmount } from './currency-codes.js';
import type { FormField } from './form-types.js';

function numericValue(raw: unknown): number {
  if (raw === undefined || raw === null || raw === '') return 0;
  const str =
    typeof raw === 'object' && raw !== null && 'amount' in raw
      ? currencyAmount(raw)
      : String(raw);
  const n = typeof raw === 'number' ? raw : Number(str.replace(/[,$%]/g, ''));
  return Number.isFinite(n) ? n : 0;
}

export function computeTotal(
  fieldKeys: string[],
  values: Record<string, unknown>,
  fields: FormField[],
): number {
  let sum = 0;
  for (const f of fields) {
    const key = getFieldPayloadKey(f);
    if (fieldKeys.length > 0 && !fieldKeys.includes(key)) continue;
    if (f.type !== 'number' && f.type !== 'currency' && f.type !== 'percentage')
      continue;
    sum += numericValue(values[f.id] ?? values[key]);
  }
  return sum;
}

/** Replace {{fieldKey}} tokens then evaluate simple arithmetic. */
export function computeFormula(
  expression: string,
  values: Record<string, unknown>,
  fields: FormField[],
): number | null {
  if (!expression.trim()) return null;
  let expr = expression.trim();
  for (const f of fields) {
    const key = getFieldPayloadKey(f);
    const token = new RegExp(`\\{\\{\\s*${key}\\s*\\}\\}`, 'gi');
    expr = expr.replace(
      token,
      String(numericValue(values[f.id] ?? values[key])),
    );
  }
  if (!/^[\d\s+\-*/().]+$/.test(expr)) return null;
  try {
    // eslint-disable-next-line no-new-func
    const result = Function(`"use strict"; return (${expr});`)();
    return typeof result === 'number' && Number.isFinite(result)
      ? result
      : null;
  } catch {
    return null;
  }
}
