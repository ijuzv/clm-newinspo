import type { FormField } from './form-types.js';

const FLAGS = {
  required: true,
  showInList: true,
  businessLogic: false,
  locked: true,
  labelPosition: 'top' as const,
};

/** Required + locked + eligible for business-logic rules. */
const FLAGS_LOGIC = { ...FLAGS, businessLogic: true };

/** Optional list/logic flags without lock so trash icon remains visible. */
const OPTIONAL = {
  required: false,
  showInList: true,
  businessLogic: false,
  labelPosition: 'top' as const,
};

/** Optional but eligible for business-logic rules. */
const OPTIONAL_LOGIC = { ...OPTIONAL, businessLogic: true };

/** Stable id for the default RFP vendor invitation field. */
export const RFP_VENDOR_FIELD_ID = 'rfp-vendor';

/** Stable fieldKey for the default RFP vendor invitation field (survives DB id remap). */
export const RFP_VENDOR_FIELD_KEY = 'vendor';

export function isRfpPrimaryVendorField(field: FormField): boolean {
  return (
    field.type === 'vendor' &&
    (field.id === RFP_VENDOR_FIELD_ID ||
      field.fieldKey?.trim() === RFP_VENDOR_FIELD_KEY)
  );
}

/** Stable id for the default RFP currency field. */
export const RFP_CURRENCY_FIELD_ID = 'rfp-currency';

/** Stable fieldKey for the default RFP currency field (survives DB id remap). */
export const RFP_CURRENCY_FIELD_KEY = 'currency';

export function isRfpPrimaryCurrencyField(field: FormField): boolean {
  return (
    field.type === 'currency' &&
    (field.id === RFP_CURRENCY_FIELD_ID ||
      field.fieldKey?.trim() === RFP_CURRENCY_FIELD_KEY)
  );
}

/** Timeline date rules for published schemas missing the new field props. */
const RFP_TIMELINE_FIELD_DEFAULTS: Record<string, Partial<FormField>> = {
  submission_start_date: {
    clearFieldKeysOnChange: [
      'submission_deadline',
      'vendor_question_deadline',
    ],
  },
  submission_deadline: {
    minDateFromFieldKey: 'submission_start_date',
  },
  vendor_question_deadline: {
    enabledWhenAllFilled: [
      'submission_start_date',
      'submission_deadline',
    ],
    minDateOnOrAfterFieldKey: 'submission_start_date',
    maxDateFromFieldKey: 'submission_deadline',
  },
};

/** Richtext fieldKeys seeded with FLAGS.required — force on legacy published schemas. */
const RFP_REQUIRED_RICHTEXT_FIELD_KEYS = new Set([
  'description',
  'scope_of_work',
  'business_requirements',
  'expected_deliverables',
  'required_services',
  'expected_outcomes',
]);

/**
 * Published templates store DB UUIDs as field ids; lookupSelection / currencyCodeOnly /
 * timeline date rules / required richtext may be missing on legacy rows.
 * - Primary vendor invitation (`fieldKey: vendor`) defaults to multi; other vendor fields to single.
 * - Primary currency (`fieldKey: currency`) defaults to code-only picker.
 * - Timeline dates get clear / min-max / enable-when rules.
 * - Required richtexts get `required: true` when fieldKey matches seed FLAGS.
 */
export function applyRfpVendorFieldDefaults(fields: FormField[]): FormField[] {
  return fields.map((field) => {
    const key = field.fieldKey?.trim();
    const timeline = key ? RFP_TIMELINE_FIELD_DEFAULTS[key] : undefined;
    let next: FormField = timeline ? { ...field, ...timeline } : field;

    if (
      next.type === 'richtext' &&
      key &&
      RFP_REQUIRED_RICHTEXT_FIELD_KEYS.has(key) &&
      !next.required
    ) {
      next = { ...next, required: true };
    }

    if (isRfpPrimaryCurrencyField(next)) {
      const code = next.currencyCode ?? 'USD';
      next = {
        ...next,
        currencyCodeOnly: true,
        currencyCode: code,
        // Seed form state — CurrencyField only *displays* currencyCode when value is empty.
        defaultValue: next.defaultValue ?? code,
      };
    }

    if (next.lookupSelection === 'single' || next.lookupSelection === 'multi') {
      return next;
    }
    if (isRfpPrimaryVendorField(next)) {
      return { ...next, lookupSelection: 'multi' as const };
    }
    if (next.type === 'vendor') {
      return { ...next, lookupSelection: 'single' as const };
    }
    return next;
  });
}

/**
 * RFP requestor + procurement block seeded when RFP form type is selected.
 * Ordered for grid layout and mobile stacking.
 */
export function createDefaultRfpFields(): FormField[] {
  return [
    {
      id: 'rfp-form-header',
      type: 'formheader',
      label: '',
      subtitle: '',
      metaText: '',
      imageUrl: '',
      darkImageUrl: '',
      colSpan: 2,
      // unlocked - optional; trash / remove allowed
    },
    { id: 'rfp-sec-requestor-info', type: 'section', label: 'Requestor Information', colSpan: 2, ...FLAGS },
    {
      id: 'rfp-requestor-name',
      type: 'text',
      label: 'Requestor Name',
      fieldKey: 'requestor_name',
      readOnly: true,
      readOnlyLocked: true,
      colSpan: 1,
      ...FLAGS_LOGIC,
    },
    {
      id: 'rfp-requestor-email',
      type: 'email',
      label: 'Requestor Email',
      fieldKey: 'requestor_email',
      readOnly: true,
      readOnlyLocked: true,
      colSpan: 1,
      ...FLAGS_LOGIC,
    },
    {
      id: 'rfp-department',
      type: 'department',
      label: 'Department',
      fieldKey: 'department',
      placeholder: 'Select a department...',
      colSpan: 1,
      ...FLAGS_LOGIC,
    },
    { id: 'rfp-sec-basic-info', type: 'section', label: 'Basic Information', colSpan: 2, ...FLAGS },
    { id: 'rfp-name', type: 'text', label: 'RFP Name', fieldKey: 'rfp_name', colSpan: 1, ...FLAGS },
    {
      id: 'rfp-category',
      type: 'select',
      label: 'RFP Category',
      fieldKey: 'rfp_category',
      placeholder: 'Select a RFP Category...',
      optionItems: [
        { label: 'IT & Software', value: 'it & software' },
        { label: 'IT Hardware', value: 'it & hardware' },
        { label: 'Cloud & Infrastructure', value: 'cloud & infrastructure' },
        { label: 'Professional Services', value: 'professional services' },
        { label: 'Consulting Services', value: 'consulting services' },
        { label: 'Marketing & Advertising', value: 'marketing & advertising' },
        { label: 'Staffing & Recruitment', value: 'staffing & recruitment' },
        { label: 'Facilities & Maintenance', value: 'facilities & maintenance' },
        { label: 'Construction', value: 'construction' },
        { label: 'Equipment & Machinery', value: 'equipment & machinery' },
        { label: 'Logistics & Transportation', value: 'logistics & transportation' },
        { label: 'Security Services', value: 'security services' },
        { label: 'Legal Services', value: 'legal services' },
        { label: 'Finance & Accounting', value: 'finance & accounting' },
        { label: 'Training & Education', value: 'training & education' },
        { label: 'Other', value: 'other' },
      ],
      colSpan: 1,
      ...FLAGS_LOGIC,
    },
    {
      id: 'rfp-type',
      type: 'select',
      label: 'RFP Type',
      fieldKey: 'rfp_type',
      placeholder: 'Select a RFP Type...',
      optionItems: [
        { label: 'Product', value: 'product' },
        { label: 'Service', value: 'service' },
        { label: 'Software', value: 'software' },
        { label: 'Consulting', value: 'consulting' },
        { label: 'Professional Service', value: 'professional service' },
        { label: 'Construction', value: 'construction' },
        { label: 'Other', value: 'other' },
      ],
      colSpan: 1,
      ...FLAGS_LOGIC,
    },
    {
      id: 'rfp-priority',
      type: 'select',
      label: 'Priority',
      fieldKey: 'rfp_priority',
      placeholder: 'Select a Priority...',
      optionItems: [
        { label: 'Low', value: 'low' },
        { label: 'Medium', value: 'medium' },
        { label: 'High', value: 'high' },
        { label: 'Critical', value: 'critical' },
      ],
      colSpan: 1,
      ...FLAGS_LOGIC,
    },
    {
      id: 'rfp-description',
      type: 'richtext',
      label: 'Description',
      fieldKey: 'description',
      colSpan: 2,
      ...FLAGS,
    },
    { id: 'rfp-sec-requirement-info', type: 'section', label: 'Requirement Information', colSpan: 2, ...FLAGS },
    {
      id: 'rfp-scope-of-work',
      type: 'richtext',
      label: 'Scope of Work',
      fieldKey: 'scope_of_work',
      colSpan: 2,
      ...FLAGS,
    },
    {
      id: 'rfp-business-requirements',
      type: 'richtext',
      label: 'Business Requirements',
      fieldKey: 'business_requirements',
      colSpan: 2,
      ...FLAGS,
    },
    {
      id: 'rfp-technical-requirements',
      type: 'richtext',
      label: 'Technical Requirements',
      fieldKey: 'technical_requirements',
      colSpan: 2,
      ...OPTIONAL,
    },
    {
      id: 'rfp-expected-deliverables',
      type: 'richtext',
      label: 'Expected Deliverables',
      fieldKey: 'expected_deliverables',
      colSpan: 2,
      ...FLAGS,
    },
    {
      id: 'rfp-required-services',
      type: 'richtext',
      label: 'Required Services',
      fieldKey: 'required_services',
      colSpan: 2,
      ...FLAGS,
    },
    {
      id: 'rfp-expected-outcomes',
      type: 'richtext',
      label: 'Expected Outcomes',
      fieldKey: 'expected_outcomes',
      colSpan: 2,
      ...FLAGS,
    },
    {
      id: 'rfp-implementation-requirements',
      type: 'richtext',
      label: 'Implementation Requirements',
      fieldKey: 'implementation_requirements',
      colSpan: 2,
      ...OPTIONAL,
    },
    {
      id: 'rfp-support-requirements',
      type: 'richtext',
      label: 'Support Requirements',
      fieldKey: 'support_requirements',
      colSpan: 2,
      ...OPTIONAL,
    },
    {
      id: 'rfp-vendor-qualifications',
      type: 'richtext',
      label: 'Vendor Qualifications',
      fieldKey: 'vendor_qualifications',
      colSpan: 2,
      ...OPTIONAL,
    },
    {
      id: 'rfp-compliance-requirements',
      type: 'richtext',
      label: 'Compliance Requirements',
      fieldKey: 'compliance_requirements',
      colSpan: 2,
      ...OPTIONAL,
    },
    { id: 'rfp-sec-timeline', type: 'section', label: 'Timeline', colSpan: 2, ...FLAGS },
    {
      id: 'rfp-submission-start-date',
      type: 'date',
      label: 'Submission Start Date',
      fieldKey: 'submission_start_date',
      clearFieldKeysOnChange: [
        'submission_deadline',
        'vendor_question_deadline',
      ],
      colSpan: 1,
      ...FLAGS,
    },
    {
      id: 'rfp-submission-deadline',
      type: 'date',
      label: 'Submission Deadline',
      fieldKey: 'submission_deadline',
      minDateFromFieldKey: 'submission_start_date',
      colSpan: 1,
      ...FLAGS,
    },
    {
      id: 'rfp-vendor-question-deadline',
      type: 'date',
      label: 'Vendor Question Deadline',
      fieldKey: 'vendor_question_deadline',
      enabledWhenAllFilled: [
        'submission_start_date',
        'submission_deadline',
      ],
      minDateOnOrAfterFieldKey: 'submission_start_date',
      maxDateFromFieldKey: 'submission_deadline',
      colSpan: 1,
      ...FLAGS,
    },
    // {
    //   id: 'rfp-expected-award-date',
    //   type: 'date',
    //   label: 'Expected Award Date',
    //   fieldKey: 'expected_award_date',
    //   minDateFromFieldKey: 'submission_deadline',
    //   colSpan: 1,
    //   ...OPTIONAL,
    // },
    { id: 'rfp-sec-budget-commercial', type: 'section', label: 'Budget & Commercial', colSpan: 2, ...FLAGS },
    {
      id: 'rfp-budget-type',
      type: 'select',
      label: 'Budget Type',
      fieldKey: 'budget_type',
      placeholder: 'Select a Budget Type...',
      optionItems: [
        { label: 'Fixed', value: 'fixed' },
        { label: 'Range', value: 'range' },
        { label: 'Not Disclosed', value: 'not disclosed' },
        { label: 'To Be Determined', value: 'to be determined' },
      ],
      colSpan: 1,
      ...FLAGS_LOGIC,
    },
    {
      id: 'rfp-currency',
      type: 'currency',
      label: 'Currency',
      fieldKey: 'currency',
      currencyCode: 'USD',
      currencyCodeOnly: true,
      defaultValue: 'USD',
      colSpan: 1,
      ...FLAGS,
    },
    {
      id: 'rfp-minimum-budget',
      type: 'number',
      label: 'Minimum Budget',
      fieldKey: 'minimum_budget',
      colSpan: 1,
      ...OPTIONAL_LOGIC,
    },
    {
      id: 'rfp-maximum-budget',
      type: 'number',
      label: 'Maximum Budget',
      fieldKey: 'maximum_budget',
      colSpan: 1,
      ...FLAGS_LOGIC,
    },
    {
      id: 'rfp-payment-includes-tax',
      type: 'radio',
      label: 'Does this payment include tax?',
      fieldKey: 'payment_includes_tax',
      optionLayout: 'horizontal',
      optionItems: [
        { label: 'Yes', value: 'yes' },
        { label: 'No', value: 'no' },
      ],
      colSpan: 2,
      ...FLAGS,
    },
    {
      id: 'rfp-payment-terms',
      type: 'select',
      label: 'Payment Terms',
      fieldKey: 'payment_terms',
      placeholder: 'Select a Payment Term...',
      optionItems: [
        { label: 'Upfront / Advance Payment', value: 'upfront' },
        { label: 'Net 15 Days', value: 'net 15' },
        { label: 'Net 30 Days', value: 'net 30' },
        { label: 'Net 45 Days', value: 'net 45' },
        { label: 'Net 60 Days', value: 'net 60' },
        { label: 'Net 90 Days', value: 'net 90' },
        { label: 'Milestone Based', value: 'milestone based' },
        { label: 'On Delivery', value: 'delivery based' },
        { label: 'Monthly Payment', value: 'monthly' },
        { label: 'Quarterly Payment', value: 'quarterly' },
        { label: 'Annual Payment', value: 'annual' },
        { label: 'Mixed / Multiple Terms', value: 'mixed' },
        { label: 'Other', value: 'other' },
      ],
      colSpan: 1,
      ...OPTIONAL,
    },
    {
      id: 'rfp-payment-schedule',
      type: 'richtext',
      label: 'Payment Schedule',
      fieldKey: 'payment_schedule',
      colSpan: 2,
      ...OPTIONAL,
    },
    {
      id: 'rfp-sec-evaluation-criteria',
      type: 'section',
      label: 'Evaluation Criteria',
      colSpan: 2,
      ...FLAGS,
    },
    {
      id: 'rfp-include-evaluation-criteria',
      type: 'toggle',
      label: 'Include evaluation criteria?',
      fieldKey: 'include_evaluation_criteria',
      optionItems: [
        { label: 'On', value: 'true' },
        { label: 'Off', value: 'false' },
      ],
      defaultValue: 'false',
      colSpan: 2,
      ...FLAGS,
    },
    {
      id: 'rfp-evaluation-criteria',
      type: 'evaluationCriteria',
      label: 'Evaluation Criteria',
      fieldKey: 'evaluation_criteria',
      colSpan: 2,
      showWhen: [
        {
          fieldId: 'rfp-include-evaluation-criteria',
          operator: 'equals',
          value: 'true',
        },
      ],
      ...FLAGS,
    },
    { id: 'rfp-sec-documents', type: 'section', label: 'Documents', colSpan: 2, ...FLAGS },
    {
      id: 'rfp-document',
      type: 'file',
      label: 'RFP Document',
      fieldKey: 'rfp_document',
      accept: 'application/pdf,.pdf',
      maxSizeMB: 30,
      multiple: false,
      colSpan: 2,
      ...OPTIONAL,
    },
    {
      id: 'rfp-sow-document',
      type: 'file',
      label: 'Scope of Work Document',
      fieldKey: 'scope_of_work_document',
      accept: 'application/pdf,.pdf',
      maxSizeMB: 30,
      multiple: false,
      colSpan: 2,
      ...OPTIONAL,
    },
    {
      id: 'rfp-technical-specification',
      type: 'file',
      label: 'Technical Specification',
      fieldKey: 'technical_specification',
      accept: 'application/pdf,.pdf',
      maxSizeMB: 30,
      multiple: false,
      colSpan: 2,
      ...OPTIONAL,
    },
    {
      id: 'rfp-terms-conditions',
      type: 'file',
      label: 'Terms & Conditions',
      fieldKey: 'terms_conditions',
      accept: 'application/pdf,.pdf',
      maxSizeMB: 30,
      multiple: false,
      colSpan: 2,
      ...OPTIONAL,
    },
    {
      id: 'rfp-pricing-template',
      type: 'file',
      label: 'Pricing Template',
      fieldKey: 'pricing_template',
      accept: 'application/pdf,.pdf',
      maxSizeMB: 30,
      multiple: false,
      colSpan: 2,
      ...OPTIONAL,
    },
    {
      id: 'rfp-supporting-documents',
      type: 'file',
      label: 'Supporting Documents',
      fieldKey: 'supporting_documents',
      accept: '',
      maxSizeMB: 30,
      multiple: true,
      colSpan: 2,
      ...OPTIONAL,
    },
    { id: 'rfp-sec-vendor-invitation', type: 'section', label: 'Vendor invitation', colSpan: 2, ...FLAGS },
    {
      id: RFP_VENDOR_FIELD_ID,
      type: 'vendor',
      label: 'Vendor',
      fieldKey: 'vendor',
      placeholder: 'Select a vendor...',
      lookupSelection: 'multi',
      colSpan: 2,
      ...FLAGS,
    },
    {
      id: 'rfp-allow-proposal-revision',
      type: 'radio',
      label: 'Do you allow vendors to revise their proposals?',
      fieldKey: 'allow_proposal_revision',
      optionLayout: 'horizontal',
      optionItems: [
        { label: 'Yes', value: 'yes' },
        { label: 'No', value: 'no' },
      ],
      colSpan: 2,
      ...OPTIONAL,
    },
  ];
}

/** ponytail: guard seed shape - fails in DEV if defaults drift */
if ((import.meta as ImportMeta & { env?: { DEV?: boolean } }).env?.DEV) {
  const fields = createDefaultRfpFields();
  const locked = fields.filter((f) => f.id !== 'rfp-form-header');
  const optionalIds = new Set([
    'rfp-technical-requirements',
    'rfp-implementation-requirements',
    'rfp-support-requirements',
    'rfp-vendor-qualifications',
    'rfp-compliance-requirements',
    'rfp-vendor-question-deadline',
    'rfp-expected-award-date',
    'rfp-minimum-budget',
    'rfp-payment-terms',
    'rfp-payment-schedule',
    'rfp-document',
    'rfp-sow-document',
    'rfp-technical-specification',
    'rfp-terms-conditions',
    'rfp-pricing-template',
    'rfp-supporting-documents',
    'rfp-allow-proposal-revision',
  ]);
  const logicIds = new Set([
    'rfp-requestor-name',
    'rfp-requestor-email',
    'rfp-department',
    'rfp-category',
    'rfp-type',
    'rfp-priority',
    'rfp-budget-type',
    'rfp-minimum-budget',
    'rfp-maximum-budget',
  ]);
  console.assert(
    fields.length === 49 &&
    fields[0]?.type === 'formheader' &&
    fields[0]?.locked !== true &&
    fields.some((f) => f.id === 'rfp-requestor-name' && f.readOnlyLocked === true) &&
    fields.some((f) => f.id === 'rfp-requestor-email' && f.readOnlyLocked === true) &&
    fields.some((f) => f.id === 'rfp-payment-includes-tax' && f.type === 'radio') &&
    fields.some((f) => f.id === 'rfp-allow-proposal-revision' && f.type === 'radio') &&
    fields.some((f) => f.id === 'rfp-pricing-template' && f.type === 'file') &&
    fields.some((f) => f.id === 'rfp-supporting-documents' && f.type === 'file' && f.multiple === true) &&
    fields.some(
      (f) =>
        f.id === RFP_VENDOR_FIELD_ID &&
        f.type === 'vendor' &&
        f.lookupSelection === 'multi',
    ) &&
    fields.findIndex((f) => f.id === 'rfp-sec-evaluation-criteria') <
    fields.findIndex((f) => f.id === 'rfp-include-evaluation-criteria') &&
    fields.findIndex((f) => f.id === 'rfp-include-evaluation-criteria') <
    fields.findIndex((f) => f.id === 'rfp-evaluation-criteria') &&
    fields.some(
      (f) =>
        f.id === 'rfp-include-evaluation-criteria' &&
        f.type === 'toggle' &&
        f.locked === true,
    ) &&
    !fields.find((f) => f.id === 'rfp-sec-evaluation-criteria')?.showWhen
      ?.length &&
    fields.some(
      (f) =>
        f.id === 'rfp-evaluation-criteria' &&
        f.showWhen?.[0]?.fieldId === 'rfp-include-evaluation-criteria' &&
        f.showWhen?.[0]?.value === 'true',
    ) &&
    locked
      .filter((f) => optionalIds.has(f.id))
      .every((f) => f.required === false && f.locked !== true) &&
    locked
      .filter((f) => !optionalIds.has(f.id))
      .every((f) => f.locked === true) &&
    locked.every((f) => !!f.businessLogic === logicIds.has(f.id)),
    'default rfp fields drifted',
  );

  const legacy = applyRfpVendorFieldDefaults([
    {
      id: 'db-uuid-vendor',
      type: 'vendor',
      label: 'Vendor',
      fieldKey: 'vendor',
    },
    {
      id: 'extra-vendor',
      type: 'vendor',
      label: 'Alt vendor',
      fieldKey: 'alt_vendor',
    },
    {
      id: 'explicit-multi',
      type: 'vendor',
      label: 'Partners',
      fieldKey: 'partners',
      lookupSelection: 'multi',
    },
    {
      id: 'db-uuid-currency',
      type: 'currency',
      label: 'Currency',
      fieldKey: 'currency',
      currencyCode: 'USD',
    },
    {
      id: 'db-uuid-start',
      type: 'date',
      label: 'Start',
      fieldKey: 'submission_start_date',
    },
    {
      id: 'db-uuid-deadline',
      type: 'date',
      label: 'Deadline',
      fieldKey: 'submission_deadline',
    },
    {
      id: 'db-uuid-vendor-q',
      type: 'date',
      label: 'Vendor Q',
      fieldKey: 'vendor_question_deadline',
    },
    {
      id: 'db-uuid-description',
      type: 'richtext',
      label: 'Description',
      fieldKey: 'description',
    },
    {
      id: 'db-uuid-tech',
      type: 'richtext',
      label: 'Technical',
      fieldKey: 'technical_requirements',
    },
  ]);
  console.assert(
    legacy.find((f) => f.fieldKey === 'vendor')?.lookupSelection === 'multi',
    'applyRfpVendorFieldDefaults must default fieldKey vendor to multi',
  );
  console.assert(
    legacy.find((f) => f.fieldKey === 'alt_vendor')?.lookupSelection ===
    'single',
    'applyRfpVendorFieldDefaults must default other vendor fields to single',
  );
  console.assert(
    legacy.find((f) => f.fieldKey === 'partners')?.lookupSelection === 'multi',
    'applyRfpVendorFieldDefaults must preserve explicit multi',
  );
  console.assert(
    legacy.find((f) => f.fieldKey === 'currency')?.currencyCodeOnly === true,
    'applyRfpVendorFieldDefaults must default fieldKey currency to code-only',
  );
  console.assert(
    legacy.find((f) => f.fieldKey === 'currency')?.defaultValue === 'USD',
    'applyRfpVendorFieldDefaults must seed currency defaultValue',
  );
  const start = legacy.find((f) => f.fieldKey === 'submission_start_date');
  console.assert(
    start?.clearFieldKeysOnChange?.includes('submission_deadline') === true &&
    start?.clearFieldKeysOnChange?.includes('vendor_question_deadline') ===
    true,
    'applyRfpVendorFieldDefaults must clear deadline+vendor-q on start change',
  );
  console.assert(
    legacy.find((f) => f.fieldKey === 'submission_deadline')
      ?.minDateFromFieldKey === 'submission_start_date',
    'applyRfpVendorFieldDefaults must constrain deadline after start',
  );
  const vendorQ = legacy.find(
    (f) => f.fieldKey === 'vendor_question_deadline',
  );
  console.assert(
    vendorQ?.enabledWhenAllFilled?.includes('submission_start_date') ===
    true &&
    vendorQ?.minDateOnOrAfterFieldKey === 'submission_start_date' &&
    vendorQ?.maxDateFromFieldKey === 'submission_deadline',
    'applyRfpVendorFieldDefaults must constrain vendor question date window',
  );
  console.assert(
    legacy.find((f) => f.fieldKey === 'description')?.required === true,
    'applyRfpVendorFieldDefaults must force required on FLAGS richtexts',
  );
  console.assert(
    legacy.find((f) => f.fieldKey === 'technical_requirements')?.required !==
      true,
    'applyRfpVendorFieldDefaults must not force required on OPTIONAL richtexts',
  );
}
