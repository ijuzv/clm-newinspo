import { applyProposalFieldDefaults } from '../../form-builder/lib/default-proposal-fields.js';
import {
  isDecorativeField,
  isFieldVisible,
  parseSchema,
} from '../../form-builder/lib/form-types.js';
import {
  formatSubmissionFieldValue,
  parseJsonValue,
  payloadToFormValues,
} from '../../form-builder/lib/form-field-utils.js';
import { formatFieldValue } from '../../rfp-management/lib/format-field-value.js';
import type { RfpDetailCriteria } from '../../rfp-management/api/rfp-form-api.js';
import { REMOVED_PRICING_FIELD_KEYS } from '../../form-builder/lib/pricing-criteria-total.js';
import type { OverviewRow } from '../../rfp-management/lib/rfp-overview-fields.js';

const HIDDEN_ANSWER_KEYS = new Set([
  ...REMOVED_PRICING_FIELD_KEYS,
  'include_pricing_criteria',
  'proposal_declaration',
  'declaration',
]);

const WIDE_TYPES = new Set([
  'textarea',
  'richtext',
  'file',
  'evaluationCriteria',
  'pricingCriteria',
]);

export type ProposalAnswerRow = OverviewRow & {
  type: string;
  raw: unknown;
};

export { parseJsonValue } from '../../form-builder/lib/form-field-utils.js';

export function criteriaRows(value: unknown): Record<string, unknown>[] {
  const parsed = parseJsonValue(value);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return [];
  const rows = (parsed as { rows?: unknown }).rows;
  if (!Array.isArray(rows)) return [];
  return rows.filter(
    (row): row is Record<string, unknown> =>
      !!row && typeof row === 'object' && !Array.isArray(row),
  );
}

function textOrNull(value: unknown): string | null {
  if (value == null || value === '') return null;
  return String(value);
}

function finiteNumberOrNull(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function evaluationCriteriaRaw(
  payload: Record<string, unknown>,
  schema: unknown,
): unknown {
  const field = parseSchema(schema).fields.find(
    (item) =>
      item.type === 'evaluationCriteria' ||
      item.fieldKey === 'evaluation_criteria',
  );
  if (field) {
    const key = field.fieldKey?.trim() || field.id;
    if (key in payload) return payload[key];
    if (field.id in payload) return payload[field.id];
  }
  return payload.evaluation_criteria ?? payload.evaluationCriteria;
}

/** Map RFP payload evaluation_criteria into the RFP detail table row shape. */
export function evaluationCriteriaFromPayload(
  payload: Record<string, unknown>,
  schema: unknown,
): RfpDetailCriteria[] {
  return criteriaRows(evaluationCriteriaRaw(payload, schema)).map(
    (row, index) => ({
      id: String(row.id ?? `row-${index}`),
      criteria: textOrNull(row.criteria ?? row.item),
      description: textOrNull(row.description),
      weight: finiteNumberOrNull(row.weight),
      score: finiteNumberOrNull(row.score),
    }),
  );
}

function isEmptyAnswer(type: string, raw: unknown, formatted: string): boolean {
  if (type === 'pricingCriteria' || type === 'evaluationCriteria') {
    return criteriaRows(raw).length === 0;
  }
  return formatted === '—';
}

export function proposalAnswerRows(
  payload: Record<string, unknown>,
  schema: unknown,
): ProposalAnswerRow[] {
  const fields = applyProposalFieldDefaults(parseSchema(schema).fields);
  const values = payloadToFormValues(fields, payload);
  return fields
    .filter((field) => !isDecorativeField(field.type))
    .filter((field) => !HIDDEN_ANSWER_KEYS.has(field.fieldKey ?? ''))
    .filter((field) => isFieldVisible(field, fields, values))
    .map((field) => {
      const raw = parseJsonValue(values[field.id]);
      const formatted =
        field.type === 'currency'
          ? formatSubmissionFieldValue(field, raw) || '—'
          : formatFieldValue(raw);
      return {
        key: field.id,
        label: field.label || field.fieldKey || field.id,
        value: formatted,
        wide: WIDE_TYPES.has(field.type),
        type: field.type,
        raw,
      };
    })
    .filter((row) => !isEmptyAnswer(row.type, row.raw, row.value));
}
