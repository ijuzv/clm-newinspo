/**
 * Maps form-builder submission payload values onto typed
 * `formSubmissionResponses` columns.
 */

export type FieldOptionRef = {
  id: string;
  optionValue: string;
};

export type FieldForMapping = {
  id: string;
  type: string | null;
  fieldKey: string | null;
  label?: string | null;
  currencyCode: string | null;
  /** When true, field drives workflow routing — locked on referback resubmit. */
  businessLogic?: boolean;
  inputOptions: FieldOptionRef[];
};

export type ResponseCreateRow = {
  fieldId: string;
  optionValueRef?: string | null;
  lookupOptionRef?: string | null;
  valueText?: string | null;
  valueNum?: number | null;
  valueBool?: boolean | null;
  valueDate?: Date | null;
  valueTs?: Date | null;
  dateFrom?: Date | null;
  dateTo?: Date | null;
  dialCode?: string | null;
  phoneNumber?: string | null;
  currencyCode?: string | null;
  valueAttachmentId?: string | null;
  createdBy?: string | null;
  updatedBy?: string | null;
};

/** Single-entity lookup fields that store soft UUID + code. */
export const ENTITY_LOOKUP_TYPES = new Set([
  'department',
  'role',
  'user',
  'vendor',
]);

const DECORATIVE_TYPES = new Set([
  'heading',
  'paragraph',
  'divider',
  'button',
  'banner',
  'spacer',
]);

const MULTI_OPTION_TYPES = new Set(['multicheckbox', 'multiselect', 'users']);

function payloadKey(field: FieldForMapping): string {
  return field.fieldKey?.trim() || field.id;
}

function getPayloadValue(
  field: FieldForMapping,
  payload: Record<string, unknown>,
): unknown {
  const key = payloadKey(field);
  if (payload[key] !== undefined) return payload[key];
  return payload[field.id];
}

function parseLookupPayload(value: unknown): {
  id: string | null;
  code: string | null;
} {
  if (value == null || value === '') return { id: null, code: null };
  if (typeof value === 'object' && !Array.isArray(value)) {
    const o = value as { id?: unknown; code?: unknown };
    const id =
      typeof o.id === 'string' && o.id.trim() ? o.id.trim() : null;
    const code =
      o.code != null && String(o.code).trim()
        ? String(o.code).trim()
        : null;
    return { id, code };
  }
  return { id: null, code: String(value) };
}

function parseDateOnly(value: unknown): Date | null {
  if (value == null || value === '') return null;
  const s = String(value).slice(0, 10);
  const d = new Date(`${s}T00:00:00.000Z`);
  return Number.isNaN(d.getTime()) ? null : d;
}

function parseTimestamp(value: unknown): Date | null {
  if (value == null || value === '') return null;
  const d = new Date(String(value));
  return Number.isNaN(d.getTime()) ? null : d;
}

function parseNumber(value: unknown): number | null {
  if (value == null || value === '') return null;
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n : null;
}

function findOptionId(options: FieldOptionRef[], raw: unknown): string | null {
  if (raw == null || raw === '') return null;
  const needle = String(raw);
  const match = options.find(
    (o) => o.optionValue === needle || o.id === needle,
  );
  return match?.id ?? null;
}

function emptyRow(fieldId: string, actorId: string): ResponseCreateRow {
  return {
    fieldId,
    optionValueRef: null,
    lookupOptionRef: null,
    valueText: null,
    valueNum: null,
    valueBool: null,
    valueDate: null,
    valueTs: null,
    dateFrom: null,
    dateTo: null,
    dialCode: null,
    phoneNumber: null,
    currencyCode: null,
    createdBy: actorId,
    updatedBy: actorId,
  };
}

function mapFieldValue(
  field: FieldForMapping,
  value: unknown,
  actorId: string,
): ResponseCreateRow | null {
  if (value === undefined) return null;

  const row = emptyRow(field.id, actorId);
  const type = field.type ?? '';

  if (ENTITY_LOOKUP_TYPES.has(type)) {
    const { id, code } = parseLookupPayload(value);
    row.lookupOptionRef = id;
    row.valueText = code;
    return row;
  }

  if (type === 'currency') {
    if (typeof value === 'object' && value !== null && 'amount' in value) {
      const v = value as { amount?: string | number; currency?: string };
      row.currencyCode = v.currency ?? field.currencyCode ?? 'USD';
      row.valueNum = parseNumber(v.amount);
    } else {
      row.currencyCode = field.currencyCode ?? 'USD';
      row.valueNum = parseNumber(value);
    }
    return row;
  }

  if (type === 'phone') {
    if (typeof value === 'object' && value !== null) {
      const v = value as { dialCode?: string; number?: string };
      row.dialCode = v.dialCode ?? null;
      row.phoneNumber = v.number != null ? String(v.number) : null;
    } else if (value != null && value !== '') {
      row.phoneNumber = String(value);
    }
    return row;
  }

  if (type === 'daterange') {
    if (typeof value === 'object' && value !== null) {
      const v = value as { from?: string; to?: string };
      row.dateFrom = parseDateOnly(v.from);
      row.dateTo = parseDateOnly(v.to);
    }
    return row;
  }

  if (type === 'checkbox' || type === 'terms' || type === 'toggle') {
    row.valueBool =
      value === true ||
      value === 'true' ||
      value === '1' ||
      value === 'yes' ||
      value === 'on';
    return row;
  }

  if (
    type === 'number' ||
    type === 'percentage' ||
    type === 'formula' ||
    type === 'total'
  ) {
    row.valueNum = parseNumber(value);
    return row;
  }

  if (type === 'date') {
    row.valueDate = parseDateOnly(value);
    return row;
  }

  if (type === 'timestamp' || type === 'datetime') {
    row.valueTs = parseTimestamp(value);
    return row;
  }

  if (type === 'select' || type === 'radio' || type === 'dropdown') {
    row.optionValueRef = findOptionId(field.inputOptions, value);
    row.valueText = value != null && value !== '' ? String(value) : null;
    return row;
  }

  // One row per field (unique constraint) — store multi-values as JSON text.
  if (MULTI_OPTION_TYPES.has(type) || type === 'file') {
    if (value == null || value === '') {
      row.valueText = null;
      return row;
    }
    if (Array.isArray(value)) {
      const first = value[0];
      row.optionValueRef = findOptionId(field.inputOptions, first);
      row.valueText = JSON.stringify(value);
    } else {
      row.optionValueRef = findOptionId(field.inputOptions, value);
      row.valueText = String(value);
    }
    return row;
  }

  if (typeof value === 'boolean') {
    row.valueBool = value;
    return row;
  }

  if (typeof value === 'number') {
    row.valueNum = value;
    return row;
  }

  if (typeof value === 'object' && value !== null) {
    row.valueText = JSON.stringify(value);
    return row;
  }

  if (value === null || value === '') {
    row.valueText = null;
    return row;
  }

  row.valueText = String(value);
  return row;
}

/**
 * Referback resubmit: apply only non–businessLogic values from `incoming`;
 * keep existing values for businessLogic fields.
 */
export function mergeReferbackPayload(
  fields: FieldForMapping[],
  incoming: Record<string, unknown>,
  existing: Record<string, unknown>,
): Record<string, unknown> {
  const out: Record<string, unknown> = { ...existing };

  for (const field of fields) {
    if (field.type && DECORATIVE_TYPES.has(field.type)) continue;
    if (field.businessLogic) continue;
    const value = getPayloadValue(field, incoming);
    if (value === undefined) continue;
    out[payloadKey(field)] = value;
  }

  return out;
}

/**
 * Converts a client submission payload into Prisma create rows for responses.
 */
export function mapPayloadToResponseRows(
  fields: FieldForMapping[],
  payload: Record<string, unknown>,
  actorId: string,
): ResponseCreateRow[] {
  const rows: ResponseCreateRow[] = [];

  for (const field of fields) {
    if (field.type && DECORATIVE_TYPES.has(field.type)) continue;
    const value = getPayloadValue(field, payload);
    if (value === undefined) continue;
    const row = mapFieldValue(field, value, actorId);
    if (row) rows.push(row);
  }

  return rows;
}

/**
 * Rebuilds a flat payload from stored response rows (for GET / edit UI).
 * Option A: file fields resolve via valueAttachmentId / attachment list.
 */
export function assemblePayloadFromResponses(
  fields: FieldForMapping[],
  responses: Array<{
    fieldId: string;
    optionValueRef: string | null;
    lookupOptionRef?: string | null;
    valueText: string | null;
    valueNum: number | null;
    valueBool: boolean | null;
    valueDate: Date | null;
    valueTs: Date | null;
    dateFrom: Date | null;
    dateTo: Date | null;
    dialCode: string | null;
    phoneNumber: string | null;
    currencyCode: string | null;
    valueAttachmentId?: string | null;
  }>,
  attachments: Array<{
    id: string;
    kind: string;
    fieldKey: string | null;
    fileKey: string;
    originalFileName: string | null;
    fileType: string | null;
    sizeInBytes: number | null;
    downloadUrl?: string | null;
  }> = [],
): Record<string, unknown> {
  const byFieldId = new Map(responses.map((r) => [r.fieldId, r]));
  const payload: Record<string, unknown> = {};
  const attachmentsById = new Map(attachments.map((a) => [a.id, a]));

  for (const field of fields) {
    if (field.type && DECORATIVE_TYPES.has(field.type)) continue;
    const row = byFieldId.get(field.id);
    if (!row) continue;

    const key = payloadKey(field);
    const type = field.type ?? '';

    if (ENTITY_LOOKUP_TYPES.has(type)) {
      if (row.lookupOptionRef) {
        payload[key] = {
          id: row.lookupOptionRef,
          code: row.valueText ?? '',
        };
      } else {
        payload[key] = row.valueText;
      }
      continue;
    }

    if (type === 'currency') {
      payload[key] = {
        amount: row.valueNum != null ? String(row.valueNum) : '',
        currency: row.currencyCode ?? field.currencyCode ?? 'USD',
      };
      continue;
    }

    if (type === 'phone') {
      payload[key] = {
        dialCode: row.dialCode ?? undefined,
        number: row.phoneNumber ?? '',
      };
      continue;
    }

    if (type === 'daterange') {
      payload[key] = {
        from: row.dateFrom
          ? row.dateFrom.toISOString().slice(0, 10)
          : undefined,
        to: row.dateTo ? row.dateTo.toISOString().slice(0, 10) : undefined,
      };
      continue;
    }

    if (type === 'checkbox' || type === 'terms' || type === 'toggle') {
      payload[key] = row.valueBool ?? false;
      continue;
    }

    if (
      type === 'number' ||
      type === 'percentage' ||
      type === 'formula' ||
      type === 'total'
    ) {
      payload[key] = row.valueNum;
      continue;
    }

    if (type === 'date') {
      payload[key] = row.valueDate
        ? row.valueDate.toISOString().slice(0, 10)
        : null;
      continue;
    }

    if (type === 'timestamp' || type === 'datetime') {
      payload[key] = row.valueTs ? row.valueTs.toISOString() : null;
      continue;
    }

    if (MULTI_OPTION_TYPES.has(type) || type === 'file') {
      if (type === 'file') {
        const keyName = field.fieldKey?.trim() || field.id;
        const fromFieldKey = attachments.filter(
          (a) => a.kind === 'field' && a.fieldKey === keyName,
        );
        const idsFromText = parseAttachmentIdList(row.valueText);
        const primary = row.valueAttachmentId;
        const ids = [
          ...new Set(
            [
              ...(primary ? [primary] : []),
              ...idsFromText,
              ...fromFieldKey.map((a) => a.id),
            ].filter(Boolean),
          ),
        ] as string[];
        if (ids.length) {
          payload[key] = ids.map((id) => {
            const a = attachmentsById.get(id);
            return {
              attachmentId: id,
              path: a?.fileKey ?? '',
              name: a?.originalFileName ?? '',
              size: a?.sizeInBytes ?? 0,
              type: a?.fileType ?? '',
              downloadUrl: a?.downloadUrl ?? null,
            };
          });
          continue;
        }
      }
      if (row.valueText) {
        try {
          payload[key] = JSON.parse(row.valueText);
          continue;
        } catch {
          /* fall through */
        }
      }
      payload[key] = row.valueText;
      continue;
    }

    if (
      row.valueBool != null &&
      row.valueText == null &&
      row.valueNum == null
    ) {
      payload[key] = row.valueBool;
      continue;
    }

    if (row.valueNum != null && row.valueText == null) {
      payload[key] = row.valueNum;
      continue;
    }

    const opt = field.inputOptions.find((o) => o.id === row.optionValueRef);
    payload[key] = opt?.optionValue ?? row.valueText;
  }

  return payload;
}

function parseAttachmentIdList(valueText: string | null): string[] {
  if (!valueText?.trim()) return [];
  try {
    const parsed = JSON.parse(valueText) as unknown;
    if (Array.isArray(parsed)) {
      return parsed
        .map((item) => {
          if (typeof item === 'string') return item;
          if (item && typeof item === 'object' && 'attachmentId' in item) {
            return String(
              (item as { attachmentId?: unknown }).attachmentId ?? '',
            );
          }
          return '';
        })
        .filter(Boolean);
    }
  } catch {
    /* single uuid */
  }
  const t = valueText.trim();
  return t ? [t] : [];
}
