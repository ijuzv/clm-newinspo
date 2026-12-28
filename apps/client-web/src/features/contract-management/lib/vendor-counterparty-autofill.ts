import type { FormField } from '../../form-builder/lib/form-types.js';
import { isLookupValue } from '../../form-builder/lib/lookup-presets.js';
import type { VendorDetail } from '../../vendor-management/api/types.js';

function fieldId(
  fields: FormField[],
  fieldKey: string,
  fallbackId: string,
): string | undefined {
  return fields.find((f) => f.fieldKey === fieldKey || f.id === fallbackId)?.id;
}

export function vendorIdFromFormValue(value: unknown): string | undefined {
  if (isLookupValue(value) && value.id?.trim()) return value.id.trim();
  return undefined;
}

export function isPrimaryCounterpartyField(field: FormField): boolean {
  return (
    field.fieldKey === 'primary_name' ||
    field.fieldKey === 'primary_email' ||
    field.id === 'def-cp-primary-name' ||
    field.id === 'def-cp-primary-email'
  );
}

export function isDigitalCounterpartySignature(
  fields: FormField[],
  values: Record<string, unknown>,
): boolean {
  const required = fields.find(
    (f) =>
      f.fieldKey === 'counterparty_signature_required' ||
      f.id === 'def-cp-sign-required',
  );
  const method = fields.find(
    (f) =>
      f.fieldKey === 'signature_method' || f.id === 'def-cp-sign-method',
  );
  const requiredVal = required ? String(values[required.id] ?? '').trim() : '';
  const methodVal = method ? String(values[method.id] ?? '').trim() : '';
  return requiredVal === 'yes' && methodVal === 'digital';
}

export function applyVendorToCounterpartyFields(
  fields: FormField[],
  current: Record<string, unknown>,
  vendor: Pick<
    VendorDetail,
    | 'contactPersonName'
    | 'primaryContactName'
    | 'email'
    | 'primaryEmail'
    | 'secondaryContactName'
    | 'secondaryEmail'
  >,
): Record<string, unknown> {
  const next = { ...current };
  const map: Array<[string, string, string | null | undefined]> = [
    [
      'primary_name',
      'def-cp-primary-name',
      vendor.contactPersonName ?? vendor.primaryContactName,
    ],
    [
      'primary_email',
      'def-cp-primary-email',
      vendor.email ?? vendor.primaryEmail,
    ],
    [
      'secondary_name',
      'def-cp-secondary-name',
      vendor.secondaryContactName,
    ],
    [
      'secondary_email',
      'def-cp-secondary-email',
      vendor.secondaryEmail,
    ],
  ];
  for (const [key, id, raw] of map) {
    const fid = fieldId(fields, key, id);
    if (fid) next[fid] = (raw ?? '').trim();
  }
  return next;
}
