/**
 * Scalar columns needed by `responseRowToValue` + lookup resolution.
 * Do not add audit / valueAttachmentId here — list/detail DTOs map values only.
 */
export const FORM_RESPONSE_VALUE_SELECT = {
  fieldId: true,
  optionValueRef: true,
  lookupOptionRef: true,
  valueText: true,
  valueNum: true,
  valueBool: true,
  valueDate: true,
  valueTs: true,
  dateFrom: true,
  dateTo: true,
  dialCode: true,
  phoneNumber: true,
  currencyCode: true,
} as const;
