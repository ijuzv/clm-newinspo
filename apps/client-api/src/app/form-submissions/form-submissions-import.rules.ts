/** Excel / API shared import rules (no Nest). */

export const MAX_CONTRACT_IMPORT_ROWS = 500;

export const STALE_IMPORT_TEMPLATE_MESSAGE =
  'This Excel file is not from the current published contract form. Download the latest template and upload again.';

/** System fields stamped by import — not Excel columns. */
export const IMPORT_SKIP_FIELD_KEYS = new Set([
  'requestor_name',
  'requestor_email',
  'msa_document',
  'counterparty_signature_required',
  'signature_method',
  'primary_name',
  'primary_email',
  'secondary_name',
  'secondary_email',
]);

export const IMPORT_SKIP_FIELD_TYPES = new Set([
  'heading',
  'paragraph',
  'divider',
  'button',
  'banner',
  'spacer',
  'separator',
  'header',
  'formheader',
  'section',
  'alert',
  'accordion',
  'stepper',
  'formula',
  'total',
  'api',
  'file',
  'signature',
  'evaluationCriteria',
  'pricingCriteria',
]);

export function isStartOnOrBeforeEnd(
  startIso: string | undefined,
  endIso: string,
): boolean {
  const end = endIso.trim().slice(0, 10);
  const start = startIso?.trim().slice(0, 10) ?? '';
  if (!start) return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start)) return false;
  return start <= end;
}

/** Form `msa_provide`: `yes` = upload manually, `no` = generate, blank = no MSA. */
export function normalizeMsaProvide(value: unknown): string {
  if (value == null || value === '') return '';
  if (typeof value === 'object') return '';
  return String(value).trim().toLowerCase();
}

export function isValidMsaProvide(value: unknown): boolean {
  const v = normalizeMsaProvide(value);
  return v === '' || v === 'yes' || v === 'no';
}

/** API `msaDocumentsNeeded`: generate = yes, upload = no. */
export function msaDocumentsNeededFromProvide(
  provide: unknown,
): 'yes' | 'no' | undefined {
  const v = normalizeMsaProvide(provide);
  if (v === 'yes') return 'no';
  if (v === 'no') return 'yes';
  return undefined;
}

export function hasMsaUploadPath(
  msaDocument?: Array<{ path?: string | null }> | null,
): boolean {
  return Boolean(msaDocument?.some((m) => m.path?.trim()));
}

/** Excel / API Target status. Blank defaults to completed. */
export const IMPORT_TARGET_STATUS = {
  COMPLETED: 'completed',
  EXECUTED: 'executed',
} as const;

export type ImportTargetStatus =
  (typeof IMPORT_TARGET_STATUS)[keyof typeof IMPORT_TARGET_STATUS];

export function normalizeImportTargetStatus(value: unknown): string {
  if (value == null || value === '') return '';
  if (typeof value === 'object') return '';
  return String(value).trim().toLowerCase();
}

export function isValidImportTargetStatus(value: unknown): boolean {
  const v = normalizeImportTargetStatus(value);
  return (
    v === '' ||
    v === IMPORT_TARGET_STATUS.COMPLETED ||
    v === IMPORT_TARGET_STATUS.EXECUTED
  );
}

export function resolveImportTargetStatus(value: unknown): ImportTargetStatus {
  return normalizeImportTargetStatus(value) === IMPORT_TARGET_STATUS.EXECUTED
    ? IMPORT_TARGET_STATUS.EXECUTED
    : IMPORT_TARGET_STATUS.COMPLETED;
}

export function isImportableField(field: {
  type?: string | null;
  fieldKey?: string | null;
  id?: string;
}): boolean {
  const type = field.type ?? '';
  const key = (field.fieldKey?.trim() || field.id || '').trim();
  if (IMPORT_SKIP_FIELD_TYPES.has(type)) return false;
  if (IMPORT_SKIP_FIELD_KEYS.has(key)) return false;
  return Boolean(key);
}
