import type { DateFormat, FormField, TimestampFormat } from './form-types.js';
import { isDecorativeField, isFieldVisible } from './form-types.js';
import {
  currencyAmount,
  currencyCodeFromValue,
  findCurrency,
} from './currency-codes.js';

export const TIMESTAMP_FORMAT_OPTIONS = [
  { value: 'yyyy-MM-dd HH:mm', label: 'ISO (2026-06-08 14:30)' },
  { value: 'MM/dd/yyyy h:mm a', label: 'US (06/08/2026 2:30 PM)' },
  { value: 'dd/MM/yyyy HH:mm', label: 'EU (08/06/2026 14:30)' },
  { value: 'dd MMM yyyy HH:mm', label: 'Long (08 Jun 2026 14:30)' },
] as const satisfies readonly { value: TimestampFormat; label: string }[];

export const DATE_FORMAT_OPTIONS = [
  { value: 'yyyy-MM-dd', label: 'ISO (2026-06-08)' },
  { value: 'MM/dd/yyyy', label: 'US (06/08/2026)' },
  { value: 'dd/MM/yyyy', label: 'EU (08/06/2026)' },
  { value: 'dd MMM yyyy', label: 'Long (08 Jun 2026)' },
  { value: 'MMM dd, yyyy', label: 'US long (Jun 08, 2026)' },
] as const satisfies readonly { value: DateFormat; label: string }[];

export function slugifyFieldKey(label: string): string {
  return (
    label
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'field'
  );
}

export function getFieldPayloadKey(field: FormField): string {
  return field.fieldKey?.trim() || field.id;
}

export function ensureUniqueFieldKey(
  proposed: string,
  fields: FormField[],
  excludeId?: string,
): string {
  const base = slugifyFieldKey(proposed) || 'field';
  const used = new Set(
    fields
      .filter((f) => f.id !== excludeId && f.type !== 'button')
      .map((f) => getFieldPayloadKey(f)),
  );
  if (!used.has(base)) return base;
  let i = 2;
  while (used.has(`${base}_${i}`)) i++;
  return `${base}_${i}`;
}

export function buildSubmissionPayload(
  fields: FormField[],
  values: Record<string, unknown>,
): Record<string, unknown> {
  const payload: Record<string, unknown> = {};
  for (const f of fields) {
    if (isDecorativeField(f.type)) continue;
    if (!isFieldVisible(f, fields, values)) continue;
    let value = values[f.id];
    if (
      (value === undefined || value === null || value === '') &&
      f.type === 'toggle' &&
      f.defaultValue != null
    ) {
      value = f.defaultValue;
    }
    // Code-only currency shows currencyCode in the UI even when form state is empty.
    if (
      (value === undefined || value === null || value === '') &&
      f.type === 'currency' &&
      f.currencyCodeOnly
    ) {
      value = f.defaultValue ?? f.currencyCode ?? 'USD';
    }
    payload[getFieldPayloadKey(f)] = value;
  }
  return payload;
}

/** Payload values for table/object fields are sometimes stored as JSON strings. */
const STRUCTURED_PAYLOAD_TYPES = new Set<FormField['type']>([
  'pricingCriteria',
  'evaluationCriteria',
  'daterange',
  'phone',
  'currency',
  'file',
]);

export function parseJsonValue(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) return value;
  try {
    return JSON.parse(trimmed) as unknown;
  } catch {
    return value;
  }
}

function hydratePayloadValue(field: FormField, value: unknown): unknown {
  if (!STRUCTURED_PAYLOAD_TYPES.has(field.type)) return value;
  return parseJsonValue(value);
}

/** Map API/edit payload (fieldKey or id keys) onto form state keyed by field id. */
export function payloadToFormValues(
  fields: FormField[],
  payload: Record<string, unknown>,
): Record<string, unknown> {
  const next: Record<string, unknown> = {};
  for (const f of fields) {
    if (isDecorativeField(f.type)) continue;
    const key = getFieldPayloadKey(f);
    let value: unknown;
    if (payload[f.id] !== undefined) value = payload[f.id];
    else if (payload[key] !== undefined) value = payload[key];
    else continue;
    next[f.id] = hydratePayloadValue(f, value);
  }
  return next;
}

export function getOptionItems(
  field: FormField,
): { label: string; value: string }[] {
  if (field.optionItems?.length) return field.optionItems;
  return (field.options ?? []).map((o) => ({ label: o, value: o }));
}

export function parseOptionLines(
  text: string,
): { label: string; value: string }[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [label, value] = line.split('|').map((s) => s.trim());
      if (value) return { label: label || value, value };
      return { label: line, value: line };
    });
}

export function formatOptionLines(
  items: { label: string; value: string }[],
): string {
  return items
    .map((i) => (i.label === i.value ? i.label : `${i.label}|${i.value}`))
    .join('\n');
}

/** Raw on/off labels for inspector inputs (may be empty while typing). */
export function getToggleLabels(field: FormField): { on: string; off: string } {
  const items = field.optionItems?.length
    ? field.optionItems
    : [
        { label: 'On', value: 'true' },
        { label: 'Off', value: 'false' },
      ];
  const onItem = items.find((i) => i.value === 'true' || i.value === '1');
  const offItem = items.find((i) => i.value === 'false' || i.value === '0');
  return {
    on: onItem?.label ?? items[0]?.label ?? 'On',
    off: offItem?.label ?? items[1]?.label ?? 'Off',
  };
}

/** On/off labels for UI display (never empty). */
export function getToggleDisplayLabels(field: FormField): {
  on: string;
  off: string;
} {
  const { on, off } = getToggleLabels(field);
  return { on: on.trim() || 'On', off: off.trim() || 'Off' };
}

export function toggleOptionItems(
  onLabel: string,
  offLabel: string,
): { label: string; value: string }[] {
  return [
    { label: onLabel, value: 'true' },
    { label: offLabel, value: 'false' },
  ];
}

/** True when a toggle/checked value is in the "on" state (string or boolean). */
export function isToggleOn(value: unknown): boolean {
  return (
    value === true ||
    value === 'true' ||
    value === '1' ||
    value === 'yes' ||
    value === 'on'
  );
}

/** Human-readable display for stored submission / payload values. */
export function formatSubmissionFieldValue(
  field: FormField,
  value: unknown,
): string {
  if (value === undefined || value === null || value === '') return '';

  if (field.type === 'currency') {
    if (field.currencyCodeOnly) {
      const code = currencyCodeFromValue(value, '');
      if (!code) return '';
      return findCurrency(code).code;
    }
    const amount = currencyAmount(value).trim();
    if (!amount) return '';
    const code = currencyCodeFromValue(value, field.currencyCode ?? 'USD');
    const c = findCurrency(code);
    return `${c.symbol}${amount} ${c.code}`;
  }

  if (field.type === 'phone') {
    if (typeof value === 'object' && value !== null && 'number' in value) {
      const p = value as { dialCode?: string; number?: string };
      const num = String(p.number ?? '').trim();
      if (!num) return '';
      return p.dialCode ? `${p.dialCode} ${num}` : num;
    }
    return String(value);
  }

  if (field.type === 'daterange') {
    if (typeof value === 'object' && value !== null && 'from' in value) {
      const r = value as { from?: string; to?: string };
      if (r.from && r.to) return `${r.from} → ${r.to}`;
      return r.from || r.to || '';
    }
  }

  if (
    field.type === 'checkbox' ||
    field.type === 'terms' ||
    field.type === 'toggle'
  ) {
    if (field.type === 'toggle') {
      const { on, off } = getToggleDisplayLabels(field);
      if (isToggleOn(value)) return on;
      if (
        value === false ||
        value === 'false' ||
        value === '0' ||
        value === 'no' ||
        value === 'off'
      )
        return off;
    }
    return value === true ? 'Yes' : value === false ? 'No' : String(value);
  }

  if (Array.isArray(value)) {
    return value.map(String).join(', ');
  }

  if (typeof value === 'object') {
    return JSON.stringify(value);
  }

  return String(value);
}

export function getSubmissionFieldValue(
  payload: Record<string, unknown>,
  field: FormField,
): unknown {
  const key = getFieldPayloadKey(field);
  if (payload[key] !== undefined) return payload[key];
  return payload[field.id];
}
