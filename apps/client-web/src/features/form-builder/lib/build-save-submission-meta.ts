import type { FileRef } from '../../../components/FileUploadField.js';
import { normalizeFileRefs } from '../../../components/normalize-file-refs.js';
import type { SaveFormSubmissionBody } from '../api/form-submissions-api.js';
import {
  currencyAmount,
  currencyCodeFromValue,
} from './currency-codes.js';
import { lookupCodeFromValue } from './lookup-presets.js';
import type { FormField } from './form-types.js';

type SubmissionMeta = Omit<
  SaveFormSubmissionBody,
  'formTemplateId' | 'payload' | 'attachments' | 'requestorName' | 'requestorEmail'
>;

function fieldValue(
  fields: FormField[],
  values: Record<string, unknown>,
  match: (f: FormField) => boolean,
): unknown {
  const field = fields.find(match);
  return field ? values[field.id] : undefined;
}

function asTrimmedString(value: unknown): string | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value === 'object') return undefined;
  const s = String(value).trim();
  return s || undefined;
}

function asFileRefs(value: unknown): FileRef[] {
  return normalizeFileRefs(value);
}

/**
 * Lifts business-logic field values into top-level save DTO fields.
 * The API resolves vendor/department/dates/etc. from these — not from `payload`.
 */
export function buildSaveSubmissionMeta(
  fields: FormField[],
  values: Record<string, unknown>,
): SubmissionMeta {
  const meta: SubmissionMeta = {};

  const contractName = asTrimmedString(
    fieldValue(
      fields,
      values,
      (f) =>
        f.fieldKey === 'contract_name' || f.id === 'def-contract-name',
    ),
  );
  if (contractName) meta.contractName = contractName.slice(0, 100);

  const vendorCode = lookupCodeFromValue(
    fieldValue(
      fields,
      values,
      (f) =>
        f.type === 'vendor' ||
        f.fieldKey === 'vendor' ||
        f.id === 'def-vendor',
    ),
  );
  if (vendorCode) meta.vendorCode = vendorCode;

  const departmentCode = lookupCodeFromValue(
    fieldValue(
      fields,
      values,
      (f) =>
        f.type === 'department' ||
        f.fieldKey === 'department' ||
        f.id === 'def-department',
    ),
  );
  if (departmentCode) meta.departmentCode = departmentCode;

  const dates = fieldValue(
    fields,
    values,
    (f) =>
      f.type === 'daterange' &&
      (f.fieldKey === 'contract_dates' || f.id === 'def-contract-dates'),
  );
  if (dates && typeof dates === 'object') {
    const range = dates as { from?: string; to?: string };
    const start = asTrimmedString(range.from);
    const end = asTrimmedString(range.to);
    if (start) meta.contractStartDate = start;
    if (end) meta.contractEndDate = end;
  }

  const budget = fieldValue(
    fields,
    values,
    (f) =>
      f.type === 'currency' &&
      (f.fieldKey === 'budget_value' || f.id === 'def-budget-value'),
  );
  const amount = currencyAmount(budget).trim();
  if (amount) {
    meta.contractValue = {
      amount,
      currency: currencyCodeFromValue(budget, 'USD'),
    };
  }

  const msaFileField = fields.find(
    (f) =>
      f.type === 'file' &&
      (f.fieldKey === 'msa_document' || f.id === 'def-msa-document'),
  );
  const msaProvide = asTrimmedString(
    fieldValue(
      fields,
      values,
      (f) => f.fieldKey === 'msa_provide' || f.id === 'def-msa-provide',
    ),
  );
  if (msaProvide === 'yes' || msaProvide === 'no') {
    // API: yes = generate, no = upload.
    // Use MSA file showWhen (survives API round-trip); matching value = upload.
    const uploadWhen = asTrimmedString(msaFileField?.showWhen?.[0]?.value);
    const isUpload =
      uploadWhen != null ? msaProvide === uploadWhen : msaProvide === 'yes';
    meta.msaDocumentsNeeded = isUpload ? 'no' : 'yes';
  }

  const msaFiles = asFileRefs(
    msaFileField ? values[msaFileField.id] : undefined,
  )
    .filter((ref) => ref?.path?.trim())
    .slice(0, 1);
  if (msaFiles.length) {
    meta.msaDocument = msaFiles.map((ref) => ({
      path: ref.path,
      name: ref.name,
      size: ref.size,
      type: ref.type,
    }));
  }

  const cpRequired = asTrimmedString(
    fieldValue(
      fields,
      values,
      (f) =>
        f.fieldKey === 'counterparty_signature_required' ||
        f.id === 'def-cp-sign-required',
    ),
  );
  if (cpRequired === 'yes') {
    const format = asTrimmedString(
      fieldValue(
        fields,
        values,
        (f) =>
          f.fieldKey === 'signature_method' || f.id === 'def-cp-sign-method',
      ),
    );
    if (format === 'digital' || format === 'manual') {
      meta.signatureFormat = format;
    }
    if (format === 'digital') {
      const primaryName = asTrimmedString(
        fieldValue(
          fields,
          values,
          (f) =>
            f.fieldKey === 'primary_name' || f.id === 'def-cp-primary-name',
        ),
      );
      const primaryEmail = asTrimmedString(
        fieldValue(
          fields,
          values,
          (f) =>
            f.fieldKey === 'primary_email' || f.id === 'def-cp-primary-email',
        ),
      );
      const secondaryName = asTrimmedString(
        fieldValue(
          fields,
          values,
          (f) =>
            f.fieldKey === 'secondary_name' ||
            f.id === 'def-cp-secondary-name',
        ),
      );
      const secondaryEmail = asTrimmedString(
        fieldValue(
          fields,
          values,
          (f) =>
            f.fieldKey === 'secondary_email' ||
            f.id === 'def-cp-secondary-email',
        ),
      );
      if (primaryName) meta.primaryName = primaryName;
      if (primaryEmail) meta.primaryEmail = primaryEmail;
      if (secondaryName) meta.secondaryName = secondaryName;
      if (secondaryEmail) meta.secondaryEmail = secondaryEmail;
    }
  }

  return meta;
}

/** ponytail: fails in DEV if vendor / MSA lift regresses */
if ((import.meta as ImportMeta & { env?: { DEV?: boolean } }).env?.DEV) {
  const vendorOnly = buildSaveSubmissionMeta(
    [
      {
        id: 'def-vendor',
        type: 'vendor',
        label: 'Vendor',
        fieldKey: 'vendor',
      },
    ],
    { 'def-vendor': 'ACME' },
  );
  console.assert(
    vendorOnly.vendorCode === 'ACME',
    'buildSaveSubmissionMeta must lift vendorCode',
  );

  const nameLift = buildSaveSubmissionMeta(
    [
      {
        id: 'def-contract-name',
        type: 'text',
        label: 'Contract Name',
        fieldKey: 'contract_name',
      },
    ],
    { 'def-contract-name': '  Acme MSA 2026  ' },
  );
  console.assert(
    nameLift.contractName === 'Acme MSA 2026',
    'buildSaveSubmissionMeta must lift contractName',
  );

  const vendorObj = buildSaveSubmissionMeta(
    [
      {
        id: 'def-vendor',
        type: 'vendor',
        label: 'Vendor',
        fieldKey: 'vendor',
      },
      {
        id: 'def-department',
        type: 'department',
        label: 'Department',
        fieldKey: 'department',
      },
    ],
    {
      'def-vendor': { id: 'v-1', code: 'ACME' },
      'def-department': { id: 'd-1', code: 'finance' },
    },
  );
  console.assert(
    vendorObj.vendorCode === 'ACME' && vendorObj.departmentCode === 'finance',
    'buildSaveSubmissionMeta must lift code from {id,code} lookup values',
  );
  console.assert(
    vendorObj.vendorCode !== '[object Object]',
    'must not stringify lookup objects',
  );

  const uploadChoice = buildSaveSubmissionMeta(
    [
      {
        id: 'def-msa-provide',
        type: 'radio',
        label: 'MSA',
        fieldKey: 'msa_provide',
        optionItems: [
          { label: 'yes', value: 'yes' },
          { label: 'no', value: 'no' },
        ],
      },
      {
        id: 'def-msa-document',
        type: 'file',
        label: 'MSA Document',
        fieldKey: 'msa_document',
        showWhen: [
          { fieldId: 'def-msa-provide', operator: 'equals', value: 'yes' },
        ],
      },
    ],
    { 'def-msa-provide': 'yes' },
  );
  console.assert(
    uploadChoice.msaDocumentsNeeded === 'no',
    'MSA showWhen match must map to API upload (no)',
  );

  const generateChoice = buildSaveSubmissionMeta(
    [
      {
        id: 'def-msa-provide',
        type: 'radio',
        label: 'MSA',
        fieldKey: 'msa_provide',
      },
      {
        id: 'def-msa-document',
        type: 'file',
        label: 'MSA Document',
        fieldKey: 'msa_document',
        showWhen: [
          { fieldId: 'def-msa-provide', operator: 'equals', value: 'yes' },
        ],
      },
    ],
    { 'def-msa-provide': 'no' },
  );
  console.assert(
    generateChoice.msaDocumentsNeeded === 'yes',
    'MSA showWhen miss must map to API generate (yes)',
  );
}
