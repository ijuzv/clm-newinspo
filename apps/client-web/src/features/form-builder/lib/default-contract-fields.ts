import type { FormField } from './form-types.js';

/** Stable id for MSA provide radio — referenced by MSA file `showWhen`. */
export const DEFAULT_MSA_RADIO_ID = 'def-msa-provide';

/** Stable id for counterparty signature required radio — referenced by method `showWhen`. */
export const DEFAULT_CP_SIGN_REQUIRED_ID = 'def-cp-sign-required';

/** Stable id for signature method radio — referenced by primary/secondary `showWhen`. */
export const DEFAULT_CP_SIGN_METHOD_ID = 'def-cp-sign-method';

const FLAGS = {
  required: true,
  showInList: true,
  businessLogic: false,
  locked: true,
  labelPosition: 'top' as const,
};

/** Required + locked + eligible for business-logic rules. */
const FLAGS_LOGIC = { ...FLAGS, businessLogic: true };

/** Locked list/logic flags without required (secondary name/email). */
const LOCKED_OPTIONAL = {
  required: false,
  showInList: true,
  businessLogic: false,
  locked: true,
  labelPosition: 'top' as const,
};

/**
 * Contract requestor block seeded at the top of a new form builder.
 * Palette-added fields append after these; drag reorder may move anything above.
 */
export function createDefaultContractFields(): FormField[] {
  return [
    {
      id: 'def-form-header',
      type: 'formheader',
      label: '',
      subtitle: '',
      metaText: '',
      imageUrl: '',
      darkImageUrl: '',
      colSpan: 2,
      // unlocked — optional; trash / remove allowed
    },
    {
      id: 'def-sec-requestor-info',
      type: 'section',
      label: 'Requestor Information',
      colSpan: 2,
      ...FLAGS,
    },
    {
      id: 'def-requestor-name',
      type: 'text',
      label: 'Requestor Name',
      fieldKey: 'requestor_name',
      readOnly: true,
      readOnlyLocked: true,
      colSpan: 1,
      ...FLAGS_LOGIC,
    },
    {
      id: 'def-requestor-email',
      type: 'email',
      label: 'Requestor Email',
      fieldKey: 'requestor_email',
      readOnly: true,
      readOnlyLocked: true,
      colSpan: 1,
      ...FLAGS_LOGIC,
    },
    {
      id: 'def-department',
      type: 'department',
      label: 'Department',
      fieldKey: 'department',
      placeholder: 'Select a department...',
      colSpan: 1,
      ...FLAGS_LOGIC,
    },
    {
      id: 'def-sec-basic-info',
      type: 'section',
      label: 'Basic Information',
      colSpan: 2,
      ...FLAGS,
    },
    {
      id: 'def-contract-name',
      type: 'text',
      label: 'Contract Name',
      fieldKey: 'contract_name',
      colSpan: 1,
      ...FLAGS,
    },
    {
      id: 'def-vendor',
      type: 'vendor',
      label: 'Vendor',
      fieldKey: 'vendor',
      placeholder: 'Select a vendor...',
      colSpan: 1,
      ...FLAGS,
    },
    {
      id: 'def-sec-timeline-budget',
      type: 'section',
      label: 'Timeline & Budget',
      colSpan: 2,
      ...FLAGS,
    },
    {
      id: 'def-contract-dates',
      type: 'daterange',
      label: 'Contract dates',
      fieldKey: 'contract_dates',
      startLabel: 'Contract start date',
      endLabel: 'Contract end date',
      dateFormat: 'dd/MM/yyyy',
      colSpan: 2,
      ...FLAGS,
    },
    {
      id: 'def-budget-value',
      type: 'currency',
      label: 'Budget Value',
      fieldKey: 'budget_value',
      currencyCode: 'USD',
      placeholder: '0.00',
      step: 0.01,
      colSpan: 1,
      ...FLAGS_LOGIC,
    },
    {
      id: 'def-sec-msa',
      type: 'section',
      label: 'MSA Documents',
      colSpan: 2,
      ...FLAGS,
    },
    {
      id: DEFAULT_MSA_RADIO_ID,
      type: 'radio',
      label: 'How would you like to provide the MSA document?',
      fieldKey: 'msa_provide',
      optionLayout: 'horizontal',
      optionItems: [
        { label: 'Upload manually', value: 'yes' },
        { label: 'Generate from the system', value: 'no' },
      ],
      colSpan: 2,
      ...FLAGS,
    },
    {
      id: 'def-msa-document',
      type: 'file',
      label: 'MSA Document',
      fieldKey: 'msa_document',
      accept: 'application/pdf,.pdf',
      maxSizeMB: 30,
      multiple: false,
      colSpan: 2,
      showWhen: [
        {
          fieldId: DEFAULT_MSA_RADIO_ID,
          operator: 'equals',
          value: 'yes',
        },
      ],
      ...FLAGS,
    },
    {
      id: 'def-sec-counterparty',
      type: 'section',
      label: 'Counterparty',
      colSpan: 2,
      ...FLAGS,
    },
    {
      id: DEFAULT_CP_SIGN_REQUIRED_ID,
      type: 'radio',
      label: 'Is counterparty signature required?',
      fieldKey: 'counterparty_signature_required',
      optionLayout: 'horizontal',
      optionItems: [
        { label: 'Yes', value: 'yes' },
        { label: 'No', value: 'no' },
      ],
      colSpan: 2,
      ...FLAGS,
    },
    {
      id: DEFAULT_CP_SIGN_METHOD_ID,
      type: 'radio',
      label: 'How would you get the signature?',
      fieldKey: 'signature_method',
      optionLayout: 'horizontal',
      optionItems: [
        { label: 'Manual', value: 'manual' },
        { label: 'Digital', value: 'digital' },
      ],
      colSpan: 2,
      showWhen: [
        {
          fieldId: DEFAULT_CP_SIGN_REQUIRED_ID,
          operator: 'equals',
          value: 'yes',
        },
      ],
      ...FLAGS,
    },
    {
      id: 'def-cp-primary-name',
      type: 'text',
      label: 'Primary Name',
      fieldKey: 'primary_name',
      colSpan: 1,
      showWhen: [
        {
          fieldId: DEFAULT_CP_SIGN_METHOD_ID,
          operator: 'equals',
          value: 'digital',
        },
      ],
      ...FLAGS,
    },
    {
      id: 'def-cp-primary-email',
      type: 'email',
      label: 'Primary Email',
      fieldKey: 'primary_email',
      colSpan: 1,
      showWhen: [
        {
          fieldId: DEFAULT_CP_SIGN_METHOD_ID,
          operator: 'equals',
          value: 'digital',
        },
      ],
      ...FLAGS,
    },
    {
      id: 'def-cp-secondary-name',
      type: 'text',
      label: 'Secondary Name',
      fieldKey: 'secondary_name',
      colSpan: 1,
      showWhen: [
        {
          fieldId: DEFAULT_CP_SIGN_METHOD_ID,
          operator: 'equals',
          value: 'digital',
        },
      ],
      ...LOCKED_OPTIONAL,
    },
    {
      id: 'def-cp-secondary-email',
      type: 'email',
      label: 'Secondary Email',
      fieldKey: 'secondary_email',
      colSpan: 1,
      showWhen: [
        {
          fieldId: DEFAULT_CP_SIGN_METHOD_ID,
          operator: 'equals',
          value: 'digital',
        },
      ],
      ...LOCKED_OPTIONAL,
    },
    {
      id: 'def-sep-bottom',
      type: 'separator',
      label: 'Page separator',
      colSpan: 2,
      ...FLAGS,
    },
  ];
}

/** ponytail: guard seed shape — fails in DEV if defaults drift */
if ((import.meta as ImportMeta & { env?: { DEV?: boolean } }).env?.DEV) {
  const fields = createDefaultContractFields();
  const byId = (id: string) => fields.find((f) => f.id === id);
  const secondary = fields.filter((f) => f.id.startsWith('def-cp-secondary'));
  const locked = fields.filter((f) => f.id !== 'def-form-header');
  const logicIds = new Set([
    'def-requestor-name',
    'def-requestor-email',
    'def-department',
    'def-budget-value',
  ]);
  console.assert(
    fields.length === 22 &&
    fields[0]?.type === 'formheader' &&
    fields[0]?.locked !== true &&
    byId('def-sec-requestor-info')?.type === 'section' &&
    byId('def-sec-basic-info')?.label === 'Basic Information' &&
    byId('def-contract-name')?.fieldKey === 'contract_name' &&
    byId('def-contract-name')?.required === true &&
    byId('def-sec-timeline-budget')?.label === 'Timeline & Budget' &&
    byId('def-sec-msa')?.label === 'MSA Documents' &&
    byId('def-sec-counterparty')?.label === 'Counterparty' &&
    byId('def-sep-bottom')?.type === 'separator' &&
    locked.every((f) => f.locked && f.showInList) &&
    locked.every((f) => !!f.businessLogic === logicIds.has(f.id)) &&
    locked
      .filter((f) => !f.id.startsWith('def-cp-secondary'))
      .every((f) => f.required) &&
    secondary.length === 2 &&
    secondary.every((f) => !f.required) &&
    byId('def-requestor-name')?.readOnly === true &&
    byId('def-requestor-name')?.readOnlyLocked === true &&
    byId('def-requestor-email')?.readOnly === true &&
    byId('def-requestor-email')?.readOnlyLocked === true &&
    byId('def-department')?.readOnlyLocked !== true &&
    fields.some((f) => f.type === 'vendor') &&
    fields.findIndex((f) => f.id === 'def-contract-name') <
      fields.findIndex((f) => f.id === 'def-vendor') &&
    fields.some(
      (f) =>
        f.id === 'def-msa-document' &&
        f.showWhen?.[0]?.value === 'yes',
    ) &&
    fields.some(
      (f) =>
        f.id === DEFAULT_CP_SIGN_METHOD_ID &&
        f.showWhen?.[0]?.value === 'yes',
    ) &&
    fields.some(
      (f) =>
        f.id === 'def-cp-primary-name' &&
        f.showWhen?.[0]?.value === 'digital',
    ) &&
    fields.some(
      (f) => f.id === 'def-cp-primary-email' && f.type === 'email',
    ) &&
    fields.some(
      (f) => f.id === 'def-cp-secondary-email' && f.type === 'email',
    ),
    'default contract fields drifted',
  );
}
