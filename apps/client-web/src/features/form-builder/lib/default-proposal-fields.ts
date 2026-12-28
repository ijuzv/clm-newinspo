import { REMOVED_PRICING_FIELD_KEYS } from './pricing-criteria-total.js';
import type { FormField } from './form-types.js';

const FLAGS = {
  required: true,
  showInList: true,
  businessLogic: false,
  locked: true,
  labelPosition: 'top' as const,
};

/** Optional list/logic flags without lock so trash icon remains visible. */
const OPTIONAL = {
  required: false,
  showInList: true,
  businessLogic: false,
  labelPosition: 'top' as const,
};

const PRICING_TOGGLE_KEY = 'include_pricing_criteria';
const CURRENCY_KEY = 'currency';
const AMOUNT_KEY = 'total_proposal_amount';
const CURRENCY_FIELD_ID = 'prp-currency';
const PRICING_TOGGLE_ID = 'prp-include-pricing-criteria';

function isPrimaryCurrencyField(field: FormField): boolean {
  return (
    field.type === 'currency' &&
    (field.id === CURRENCY_FIELD_ID || field.fieldKey?.trim() === CURRENCY_KEY)
  );
}

function asCodeOnlyCurrency(field: FormField): FormField {
  const code = field.currencyCode ?? 'USD';
  return {
    ...field,
    currencyCodeOnly: true,
    currencyCode: code,
    defaultValue: field.defaultValue ?? code,
    placeholder: undefined,
    colSpan: 1,
  };
}

function pricingToggleField(id = PRICING_TOGGLE_ID): FormField {
  return {
    id,
    type: 'toggle',
    label: 'Include pricing criteria?',
    fieldKey: PRICING_TOGGLE_KEY,
    optionItems: [
      { label: 'On', value: 'true' },
      { label: 'Off', value: 'false' },
    ],
    defaultValue: 'false',
    colSpan: 2,
    ...FLAGS,
  };
}

function currencyField(): FormField {
  return {
    id: CURRENCY_FIELD_ID,
    type: 'currency',
    label: 'Currency',
    fieldKey: CURRENCY_KEY,
    currencyCode: 'USD',
    currencyCodeOnly: true,
    defaultValue: 'USD',
    colSpan: 1,
    ...FLAGS,
  };
}

/**
 * Published templates store DB UUIDs as field ids; currency amount+code, removed
 * subtotal fields, and the pricing toggle may be missing or in the old layout.
 * - Primary currency (`fieldKey: currency`) becomes a code-only picker next to total.
 * - Subtotal / Total Discount / Total Tax are dropped.
 * - Pricing criteria is gated by `include_pricing_criteria` (default on).
 */
export function applyProposalFieldDefaults(fields: FormField[]): FormField[] {
  let next = fields
    .filter((field) => !REMOVED_PRICING_FIELD_KEYS.has(field.fieldKey ?? ''))
    .map((field) => {
      if (isPrimaryCurrencyField(field)) return asCodeOnlyCurrency(field);
      if (field.fieldKey === PRICING_TOGGLE_KEY && field.type === 'toggle') {
        return { ...field, defaultValue: 'true' };
      }
      return field;
    });

  const pricingIdx = next.findIndex((field) => field.type === 'pricingCriteria');
  if (
    pricingIdx >= 0 &&
    !next.some((field) => field.fieldKey === PRICING_TOGGLE_KEY)
  ) {
    next = [
      ...next.slice(0, pricingIdx),
      pricingToggleField(),
      ...next.slice(pricingIdx),
    ];
  }

  const toggle = next.find((field) => field.fieldKey === PRICING_TOGGLE_KEY);
  if (toggle) {
    next = next.map((field) => {
      if (field.type !== 'pricingCriteria') return field;
      if (field.showWhen?.some((rule) => rule.fieldId === toggle.id)) {
        return field;
      }
      return {
        ...field,
        showWhen: [
          { fieldId: toggle.id, operator: 'equals', value: 'true' },
        ],
      };
    });
  }

  const amountIdx = next.findIndex((field) => field.fieldKey === AMOUNT_KEY);
  if (amountIdx >= 0) {
    const currencyIdx = next.findIndex(isPrimaryCurrencyField);
    if (currencyIdx >= 0) {
      if (currencyIdx !== amountIdx - 1) {
        const [currency] = next.splice(currencyIdx, 1);
        const insertAt = next.findIndex((field) => field.fieldKey === AMOUNT_KEY);
        next.splice(insertAt, 0, currency!);
      }
    } else {
      next.splice(amountIdx, 0, currencyField());
    }
    next = next.map((field) =>
      field.fieldKey === AMOUNT_KEY ? { ...field, colSpan: 1 } : field,
    );
  }

  return next;
}

/**
 * Proposal response block seeded when Proposals form type is selected.
 * Ordered for 2-column grid layout; stacks to single column on small screens.
 */
export function createDefaultProposalFields(): FormField[] {
  return [
    {
      id: 'prp-form-header',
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
      id: 'prp-sec-info',
      type: 'section',
      label: 'Proposal Information',
      colSpan: 2,
      ...FLAGS,
    },
    {
      id: 'prp-summary',
      type: 'richtext',
      label: 'Proposal Summary',
      fieldKey: 'proposal_summary',
      colSpan: 2,
      ...FLAGS,
    },
    {
      id: 'prp-sec-response',
      type: 'section',
      label: 'Proposal Response',
      colSpan: 2,
      ...FLAGS,
    },
    {
      id: 'prp-proposed-response',
      type: 'richtext',
      label: 'Proposed Response',
      fieldKey: 'proposed_response',
      colSpan: 2,
      ...FLAGS,
    },
    {
      id: 'prp-delivery-timeline',
      type: 'richtext',
      label: 'Proposed Delivery Timeline',
      fieldKey: 'proposed_delivery_timeline',
      colSpan: 2,
      ...OPTIONAL,
    },
    {
      id: 'prp-assumptions',
      type: 'richtext',
      label: 'Assumptions',
      fieldKey: 'assumptions',
      colSpan: 2,
      ...OPTIONAL,
    },
    {
      id: 'prp-exclusions',
      type: 'richtext',
      label: 'Exclusions',
      fieldKey: 'exclusions',
      colSpan: 2,
      ...OPTIONAL,
    },
    {
      id: 'prp-sec-pricing',
      type: 'section',
      label: 'Pricing',
      colSpan: 2,
      ...FLAGS,
    },
    pricingToggleField(),
    {
      id: 'prp-pricing-criteria',
      type: 'pricingCriteria',
      label: 'Pricing Criteria',
      fieldKey: 'pricing_criteria',
      colSpan: 2,
      showWhen: [
        {
          fieldId: PRICING_TOGGLE_ID,
          operator: 'equals',
          value: 'true',
        },
      ],
      ...FLAGS,
    },
    currencyField(),
    {
      id: 'prp-total-amount',
      type: 'number',
      label: 'Total Proposal Amount',
      fieldKey: AMOUNT_KEY,
      colSpan: 1,
      ...FLAGS,
    },
    {
      id: 'prp-sec-documents',
      type: 'section',
      label: 'Documents',
      colSpan: 2,
      ...FLAGS,
    },
    {
      id: 'prp-documents',
      type: 'file',
      label: 'Proposal Documents',
      fieldKey: 'proposal_documents',
      accept: '',
      maxSizeMB: 30,
      multiple: true,
      colSpan: 2,
      ...OPTIONAL,
    },
    {
      id: 'prp-sec-declaration',
      type: 'section',
      label: 'Declaration',
      colSpan: 2,
      ...FLAGS,
    },
    {
      id: 'prp-authorized-name',
      type: 'text',
      label: 'Authorized Representative Name',
      fieldKey: 'authorized_representative_name',
      colSpan: 1,
      ...FLAGS,
    },
    {
      id: 'prp-declaration',
      type: 'checkbox',
      label:
        'I declare that the information in this proposal is true and complete, and that I am authorized to submit it on behalf of my organization.',
      fieldKey: 'proposal_declaration',
      colSpan: 2,
      ...FLAGS,
    },
  ];
}

/** ponytail: guard seed shape — fails in DEV if defaults drift */
if ((import.meta as ImportMeta & { env?: { DEV?: boolean } }).env?.DEV) {
  const fields = createDefaultProposalFields();
  const locked = fields.filter((f) => f.id !== 'prp-form-header');
  const optionalIds = new Set([
    'prp-delivery-timeline',
    'prp-assumptions',
    'prp-exclusions',
    'prp-documents',
  ]);
  const currencyIdx = fields.findIndex((f) => f.id === CURRENCY_FIELD_ID);
  const amountIdx = fields.findIndex((f) => f.id === 'prp-total-amount');
  console.assert(
    fields.length === 18 &&
    fields[0]?.type === 'formheader' &&
    fields[0]?.locked !== true &&
    fields.some((f) => f.id === 'prp-summary' && f.type === 'richtext') &&
    fields.some(
      (f) =>
        f.id === PRICING_TOGGLE_ID &&
        f.type === 'toggle' &&
        f.fieldKey === PRICING_TOGGLE_KEY &&
        f.defaultValue === 'true',
    ) &&
    fields.some(
      (f) =>
        f.id === 'prp-pricing-criteria' &&
        f.type === 'pricingCriteria' &&
        f.showWhen?.[0]?.fieldId === PRICING_TOGGLE_ID,
    ) &&
    fields[currencyIdx]?.currencyCodeOnly === true &&
    currencyIdx === amountIdx - 1 &&
    currencyIdx >
    fields.findIndex((f) => f.id === 'prp-sec-pricing') &&
    !fields.some((f) =>
      ['prp-subtotal', 'prp-total-discount', 'prp-total-tax'].includes(f.id),
    ) &&
    fields.some(
      (f) => f.id === 'prp-documents' && f.type === 'file' && f.multiple === true,
    ) &&
    fields.some((f) => f.id === 'prp-declaration' && f.type === 'checkbox') &&
    locked
      .filter((f) => optionalIds.has(f.id))
      .every((f) => f.required === false && f.locked !== true) &&
    locked
      .filter((f) => !optionalIds.has(f.id))
      .every((f) => f.locked === true),
    'default proposal fields drifted',
  );
}
