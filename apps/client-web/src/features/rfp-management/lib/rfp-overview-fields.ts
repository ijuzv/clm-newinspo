import {
  isDecorativeField,
  parseSchema,
  type FormField,
} from '../../form-builder/lib/form-types.js';
import { formatFieldValue } from './format-field-value.js';
import {
  OVERVIEW_FALLBACK,
  OVERVIEW_SECTIONS,
  isWideOverviewKey,
  SIM_CRITERIA,
} from './rfp-lifecycle-sim.js';

const WIDE_TYPES = new Set([
  'textarea',
  'richtext',
  'file',
  'evaluationCriteria',
  'pricingCriteria',
]);

export type OverviewRow = {
  key: string;
  label: string;
  value: string;
  wide: boolean;
  /** When true, `value` is HTML from a richtext field. */
  html?: boolean;
  emphasize?: 'warning' | 'danger';
};

function payloadKey(field: FormField): string {
  return field.fieldKey?.trim() || field.id;
}

function payloadValue(
  payload: Record<string, unknown>,
  field: FormField,
): unknown {
  const key = payloadKey(field);
  if (key in payload) return payload[key];
  if (field.id in payload) return payload[field.id];
  return undefined;
}

function isEmptyValue(value: unknown): boolean {
  if (value == null || value === '') return true;
  if (Array.isArray(value)) return value.length === 0;
  return false;
}

function hasDisplayValue(value: string): boolean {
  return !!value && value !== '—';
}

function valueForKey(payload: Record<string, unknown>, key: string): unknown {
  if (key in payload && payload[key] != null && payload[key] !== '') {
    return payload[key];
  }
  if (key === 'evaluation_criteria') {
    return SIM_CRITERIA.map((row) => `${row.label} - ${row.weight}%`).join('\n');
  }
  return OVERVIEW_FALLBACK[key];
}

export function overviewRows(
  payload: Record<string, unknown>,
  schema: unknown,
  sectionId: string,
  options?: { fallback?: boolean },
): OverviewRow[] {
  const fallback = options?.fallback !== false;
  const fields = parseSchema(schema).fields;
  const byKey = new Map<string, FormField>();
  for (const field of fields) {
    if (isDecorativeField(field.type)) continue;
    byKey.set(payloadKey(field), field);
  }
  const section = OVERVIEW_SECTIONS.find((item) => item.id === sectionId);
  if (!section) return [];

  return section.keys.flatMap((key) => {
    const field = byKey.get(key);
    const fromPayload = field ? payloadValue(payload, field) : payload[key];
    const raw =
      isEmptyValue(fromPayload) && fallback
        ? valueForKey(payload, key)
        : fromPayload;
    if (!fallback && isEmptyValue(raw)) return [];
    if (field?.type === 'richtext' && typeof raw === 'string') {
      const plain = formatFieldValue(raw);
      if (!fallback && !hasDisplayValue(plain)) return [];
      return [
        {
          key,
          label: field.label || key.replace(/_/g, ' '),
          value: raw,
          wide: true,
          html: true,
        },
      ];
    }
    const value = formatFieldValue(raw);
    if (!fallback && !hasDisplayValue(value)) return [];
    return [
      {
        key,
        label: field?.label || key.replace(/_/g, ' '),
        value,
        wide: field ? WIDE_TYPES.has(field.type) : isWideOverviewKey(key),
      },
    ];
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

/** Every schema field plus leftover payload keys not covered by the form. */
export function allPayloadRows(
  payload: Record<string, unknown>,
  schema: unknown,
): OverviewRow[] {
  const fields = parseSchema(schema).fields.filter(
    (field) => !isDecorativeField(field.type),
  );
  const seen = new Set<string>();
  const rows: OverviewRow[] = [];

  for (const field of fields) {
    const key = payloadKey(field);
    seen.add(key);
    seen.add(field.id);
    const raw = payloadValue(payload, field);
    if (field.type === 'richtext' && typeof raw === 'string') {
      rows.push({
        key,
        label: field.label || key.replace(/_/g, ' '),
        value: raw,
        wide: true,
        html: true,
      });
      continue;
    }
    rows.push({
      key,
      label: field.label || key.replace(/_/g, ' '),
      value: formatFieldValue(raw),
      wide: WIDE_TYPES.has(field.type),
    });
  }

  for (const [key, value] of Object.entries(payload)) {
    if (seen.has(key)) continue;
    rows.push({
      key,
      label: key.replace(/_/g, ' '),
      value: formatFieldValue(value),
      wide:
        typeof value === 'string'
          ? value.length > 80
          : Array.isArray(value) || isRecord(value),
    });
  }

  return rows;
}

/** Keys already rendered by overview section cards. */
export function overviewSectionKeys(): Set<string> {
  return new Set(OVERVIEW_SECTIONS.flatMap((section) => section.keys));
}

/** Payload keys not in overview sections, omitting empty API values. */
export function leftoverPayloadRows(
  payload: Record<string, unknown>,
  schema: unknown,
): OverviewRow[] {
  const covered = overviewSectionKeys();
  return allPayloadRows(payload, schema).filter(
    (row) => !covered.has(row.key) && hasDisplayValue(row.value),
  );
}
