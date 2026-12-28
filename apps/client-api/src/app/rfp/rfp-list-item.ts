function asText(value: unknown): string | null {
  if (value == null || value === '') return null;
  if (typeof value === 'string') {
    const text = value.replace(/<[^>]*>/g, '').trim();
    return text || null;
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  if (Array.isArray(value)) {
    const parts = value.map(asText).filter((part): part is string => !!part);
    return parts.length ? parts.join(', ') : null;
  }
  if (typeof value === 'object') {
    const row = value as Record<string, unknown>;
    return (
      asText(row.name) ??
      asText(row.label) ??
      asText(row.title) ??
      asText(row.code) ??
      asText(row.value)
    );
  }
  return null;
}

function asDate(value: unknown): string | null {
  const text = asText(value);
  if (!text) return null;
  if (/^\d{4}-\d{2}-\d{2}/.test(text)) return text.slice(0, 10);
  const date = new Date(text);
  return Number.isNaN(date.getTime())
    ? null
    : date.toISOString().slice(0, 10);
}

function pick(
  stored: string | null | undefined,
  payload: Record<string, unknown>,
  key: string,
): string | null {
  return stored?.trim() || asText(payload[key]);
}

export function listItemFromPayload(
  row: {
    id: string;
    rfpName: string | null;
    rfpNumber: string | null;
    rfpStatus: string | null;
    rfpCategory: string | null;
    rfpType: string | null;
    priority: string | null;
    departmentName: string | null;
    submissionStartDate: Date | null;
    submissionDeadline: Date | null;
    budgetType: string | null;
    currency: string | null;
    requesterName: string | null;
    invitedVendorCount: number;
    createdAt: Date | null;
    updatedAt: Date | null;
  },
  payload: Record<string, unknown>,
) {
  return {
    id: row.id,
    rfpName: pick(row.rfpName, payload, 'rfp_name'),
    rfpNumber: row.rfpNumber ?? asText(payload.rfp_number),
    status: row.rfpStatus ?? '',
    category: pick(row.rfpCategory, payload, 'rfp_category'),
    rfpType: pick(row.rfpType, payload, 'rfp_type'),
    priority: pick(row.priority, payload, 'rfp_priority'),
    department:
      row.departmentName?.trim() || asText(payload.department),
    submissionStartDate:
      (row.submissionStartDate
        ? row.submissionStartDate.toISOString().slice(0, 10)
        : null) ?? asDate(payload.submission_start_date),
    submissionDeadline:
      (row.submissionDeadline
        ? row.submissionDeadline.toISOString().slice(0, 10)
        : null) ?? asDate(payload.submission_deadline),
    budgetType: pick(row.budgetType, payload, 'budget_type'),
    currency: pick(row.currency, payload, 'currency'),
    requesterName:
      pick(row.requesterName, payload, 'requestor_name') ??
      asText(payload.requestor_name),
    invitedVendorCount: row.invitedVendorCount,
    createdAt: row.createdAt ? row.createdAt.toISOString() : null,
    updatedAt: row.updatedAt ? row.updatedAt.toISOString() : null,
  };
}

function toDateOnly(value: Date | string | null | undefined): string | null {
  if (value == null) return null;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime())
      ? null
      : value.toISOString().slice(0, 10);
  }
  const text = String(value).trim();
  if (!text) return null;
  if (/^\d{4}-\d{2}-\d{2}/.test(text)) return text.slice(0, 10);
  const date = new Date(text);
  return Number.isNaN(date.getTime()) ? null : date.toISOString().slice(0, 10);
}

function toIso(value: Date | string | null | undefined): string | null {
  if (value == null) return null;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value.toISOString();
  }
  const text = String(value).trim();
  if (!text) return null;
  const date = new Date(text);
  return Number.isNaN(date.getTime()) ? text : date.toISOString();
}

/** Map a reports.get_rfp_* row to the list DTO. */
export function listItemFromViewRow(row: {
  rfpSubmissionId: string;
  rfpNumber: string | null;
  rfpStatus: string | null;
  departmentName: string | null;
  rfpSubmittedBy: string | null;
  rfpSubmittedAt: Date | string | null;
  rfpStartDate: Date | string | null;
  rfpEndDate: Date | string | null;
  budgetCurrency: string | null;
  invitedVendorCount: number | bigint | null;
  rfpName: string | null;
  rfpCategory: string | null;
  rfpType: string | null;
  priority: string | null;
  budgetType: string | null;
  updatedAt: Date | string | null;
}) {
  return {
    id: row.rfpSubmissionId,
    rfpName: row.rfpName?.trim() || null,
    rfpNumber: row.rfpNumber?.trim() || null,
    status: row.rfpStatus ?? '',
    category: row.rfpCategory?.trim() || null,
    rfpType: row.rfpType?.trim() || null,
    priority: row.priority?.trim() || null,
    department: row.departmentName?.trim() || null,
    submissionStartDate: toDateOnly(row.rfpStartDate),
    submissionDeadline: toDateOnly(row.rfpEndDate),
    budgetType: row.budgetType?.trim() || null,
    currency: row.budgetCurrency?.trim() || null,
    requesterName: row.rfpSubmittedBy?.trim() || null,
    invitedVendorCount: Number(row.invitedVendorCount ?? 0),
    createdAt: toIso(row.rfpSubmittedAt),
    updatedAt: toIso(row.updatedAt),
  };
}
