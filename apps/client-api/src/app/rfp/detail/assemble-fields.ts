import {
  responseRowToValue,
  toDisplayValue,
} from '../../form-detail/mappers/response-value.mapper.js';

const HEADER_TYPES = new Set(['header', 'banner', 'heading']);
/** First-class arrays own these — skip so multi-vendor is not String(array). */
export const SKIP_DETAIL_TYPES = new Set([
  'vendor',
  'evaluationCriteria',
  'pricingCriteria',
  'file',
]);

export type RfpDetailFieldInput = {
  id: string;
  type: string | null;
  label: string | null;
  fieldKey: string | null;
  subtitle?: string | null;
  bannerVariant?: string | null;
  inputOptions: Array<{ id: string; optionValue: string }>;
};

export type RfpDetailResponseInput = {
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
};

export function assembleRfpDetailFields(
  fields: RfpDetailFieldInput[],
  responses: RfpDetailResponseInput[],
  lookupNameByFieldId: Map<string, string>,
): {
  details: Array<{
    fieldKey: string;
    label: string | null;
    type: string | null;
    value: unknown;
    displayValue: string;
  }>;
  headerFields: Array<{
    id: string;
    type: string;
    label: string | null;
    subtitle: string | null;
    bannerVariant: string | null;
  }>;
} {
  const fieldById = new Map(fields.map((f) => [f.id, f]));
  const optionLabelById = new Map(
    fields.flatMap((f) =>
      f.inputOptions.map((o) => [o.id, o.optionValue] as const),
    ),
  );

  const details = responses
    .map((r) => {
      const field = fieldById.get(r.fieldId);
      if (
        !field ||
        (field.type &&
          (HEADER_TYPES.has(field.type) || SKIP_DETAIL_TYPES.has(field.type)))
      ) {
        return null;
      }
      const lookupName = lookupNameByFieldId.get(r.fieldId);
      if (lookupName) {
        return {
          fieldKey: field.fieldKey?.trim() || field.id,
          label: field.label,
          type: field.type,
          value: lookupName,
          displayValue: lookupName,
        };
      }
      const value = responseRowToValue({
        ...r,
        optionLabel: r.optionValueRef
          ? (optionLabelById.get(r.optionValueRef) ?? null)
          : null,
      });
      return {
        fieldKey: field.fieldKey?.trim() || field.id,
        label: field.label,
        type: field.type,
        value,
        displayValue: toDisplayValue(value),
      };
    })
    .filter((x): x is NonNullable<typeof x> => x != null);

  const headerFields = fields
    .filter((f) => f.type && HEADER_TYPES.has(f.type))
    .map((f) => ({
      id: f.id,
      type: f.type === 'heading' ? 'header' : (f.type as string),
      label: f.label,
      subtitle: f.subtitle ?? null,
      bannerVariant: f.bannerVariant ?? null,
    }));

  return { details, headerFields };
}
