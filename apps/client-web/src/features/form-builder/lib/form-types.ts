import { normalizeFileRefs } from '../../../components/normalize-file-refs.js';
import { currencyAmount } from './currency-codes.js';
import { isRichTextEmpty } from './rich-text-empty.js';

export type FieldType =
  | 'text'
  | 'textarea'
  | 'richtext'
  | 'url'
  | 'email'
  | 'phone'
  | 'number'
  | 'currency'
  | 'percentage'
  | 'date'
  | 'timestamp'
  | 'datetime'
  | 'daterange'
  | 'select'
  | 'multiselect'
  | 'multicheckbox'
  | 'radio'
  | 'checkbox'
  | 'toggle'
  | 'terms'
  | 'user'
  | 'users'
  | 'department'
  | 'vendor'
  | 'group'
  | 'manager'
  | 'role'
  | 'roles'
  | 'lookup'
  | 'dynamicselect'
  | 'api'
  | 'file'
  | 'signature'
  | 'section'
  | 'header'
  | 'formheader'
  | 'paragraph'
  | 'separator'
  | 'accordion'
  | 'stepper'
  | 'banner'
  | 'alert'
  | 'formula'
  | 'evaluationCriteria'
  | 'pricingCriteria'
  | 'total'
  | 'approver'
  | 'reviewer'
  | 'button';

export type BannerVariant = 'info' | 'success' | 'warning' | 'error';

export type ColumnCount = 1 | 2 | 3 | 4;
export type ColSpan = ColumnCount;

export type ButtonAction =
  | 'submit'
  | 'save'
  | 'draft'
  | 'cancel'
  | 'back'
  | 'reset';
export type ButtonVariant =
  | 'default'
  | 'secondary'
  | 'outline'
  | 'ghost'
  | 'destructive'
  | 'link'
  | 'success'
  | 'warning'
  | 'accent'
  | 'info';
export type LabelPosition = 'top' | 'left' | 'placeholder' | 'floating';
export type OptionLayout = 'vertical' | 'horizontal';
/** Horizontal alignment within a grid column cell. */
export type FieldAlign = 'left' | 'center' | 'right';
export type DateFormat =
  | 'yyyy-MM-dd'
  | 'MM/dd/yyyy'
  | 'dd/MM/yyyy'
  | 'dd MMM yyyy'
  | 'MMM dd, yyyy';
export type TimestampFormat =
  | 'yyyy-MM-dd HH:mm'
  | 'MM/dd/yyyy h:mm a'
  | 'dd/MM/yyyy HH:mm'
  | 'dd MMM yyyy HH:mm';

export interface PhoneValue {
  iso: string;
  dialCode: string;
  number: string;
}

export interface CurrencyValue {
  /** ISO 4217 currency code, e.g. USD */
  currency: string;
  amount: string;
}

export type LayoutMode = 'grid' | 'free';

export type FormPageSizeId =
  | 'a4'
  | 'a3'
  | 'a5'
  | 'letter'
  | 'legal'
  | 'tabloid';

import type {
  DateRangePart,
  FieldCondition,
  RuleOperator,
  SetValueRule,
} from './form-conditions.js';
import {
  emptyFieldCondition,
  evaluateCondition,
  evaluateConditions,
  getConditionSourceFields,
  getVisibleFields,
  handleConditionalFormChange,
  isFieldVisible,
  operatorsForSourceField,
  RULE_OPERATOR_LABELS,
  RULE_OPERATORS,
} from './form-conditions.js';

export type { DateRangePart, FieldCondition, RuleOperator, SetValueRule };
export {
  emptyFieldCondition,
  evaluateCondition,
  evaluateConditions,
  getConditionSourceFields,
  getVisibleFields,
  handleConditionalFormChange,
  isFieldVisible,
  operatorsForSourceField,
  RULE_OPERATOR_LABELS,
  RULE_OPERATORS,
};

export interface FieldOptionItem {
  label: string;
  value: string;
}

export interface FormField {
  id: string;
  type: FieldType;
  label: string;
  /** Backend / API payload key. Falls back to `id` when unset. */
  fieldKey?: string;
  required?: boolean;
  placeholder?: string;
  labelPosition?: LabelPosition;
  helpText?: string;
  readOnly?: boolean;
  /**
   * Seeded system field — cannot be deleted.
   */
  locked?: boolean;
  /** When true, Read only stays on and cannot be changed in the inspector. */
  readOnlyLocked?: boolean;
  /** When true, field value appears in submission list columns. */
  showInList?: boolean;
  /** When true, field may be used in business/workflow logic. */
  businessLogic?: boolean;
  /** @deprecated Legacy in-memory property; normalized by parseSchema. */
  showItems?: boolean;
  /** @deprecated Legacy typo; normalized to businessLogic. */
  buisnessLogic?: boolean;
  /** @deprecated Legacy alias; normalized to businessLogic. */
  logicalField?: boolean;
  defaultValue?: string;
  /** Hex color for field label (e.g. #1e3a5f) */
  labelColor?: string;
  /** Hex color for input / value text */
  valueColor?: string;
  options?: string[]; // legacy — select, radio, multicheckbox
  optionItems?: FieldOptionItem[];
  /** Radio / multi-checkbox option list direction */
  optionLayout?: OptionLayout;
  /** Lookup fields can render as single or multi select in runtime. */
  lookupSelection?: 'single' | 'multi';
  /** Runtime RFP vendor grouping; omitted from saved form schemas. */
  preferredCategoryId?: string;
  colSpan?: ColSpan; // columns spanned (1–4), capped by form columnCount
  /** Horizontal alignment inside the grid cell (column layouts). */
  fieldAlign?: FieldAlign;
  // Text validation
  minLength?: number;
  maxLength?: number;
  // Number / currency / percentage / phone validation
  min?: number;
  /** Max digit count (e.g. 3 allows values like 999). */
  max?: number;
  step?: number;
  // Date / time
  dateFormat?: DateFormat;
  timestampFormat?: TimestampFormat;
  /**
   * Payload key of another date/datetime field that defines this field's
   * exclusive minimum selectable date (must be after that field's date).
   */
  minDateFromFieldKey?: string;
  /**
   * Payload key of another date field that defines this field's inclusive
   * minimum selectable date (on or after that field's date).
   */
  minDateOnOrAfterFieldKey?: string;
  /**
   * Payload key of another date field that defines this field's inclusive
   * maximum selectable date (on or before that field's date).
   */
  maxDateFromFieldKey?: string;
  /** Disable this field until every listed fieldKey has a non-empty value. */
  enabledWhenAllFilled?: string[];
  /** When this field's value changes, clear values for these fieldKeys. */
  clearFieldKeysOnChange?: string[];
  /** Label above the start date control (daterange). */
  startLabel?: string;
  /** Label above the end date control (daterange). */
  endLabel?: string;
  defaultCountryIso?: string;
  /** Default / fixed ISO 4217 currency for currency fields */
  currencyCode?: string;
  /** When true, currency field is a code picker only (no amount input). */
  currencyCodeOnly?: boolean;
  /** Runtime-only: amount stays editable but the currency picker is disabled. */
  lockCurrency?: boolean;
  // Free-form canvas layout (pixels)
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  // File upload config
  accept?: string;
  maxSizeMB?: number;
  multiple?: boolean;
  // Terms
  termsText?: string;
  // Button
  action?: ButtonAction;
  variant?: ButtonVariant;
  // Layout / decorative
  subtitle?: string;
  /** Logo / brand image URL for formheader (light theme) */
  imageUrl?: string;
  /** Logo / brand image URL for formheader (dark theme); falls back to imageUrl */
  darkImageUrl?: string;
  /** Extra line (address, phone, website) under branded header */
  metaText?: string;
  bannerVariant?: BannerVariant;
  /** Background color for formheader banner */
  bannerColor?: string;
  // Validation gating — for submit/upload buttons, require all required fields filled
  requireValid?: boolean;
  /** Show this field only when all conditions pass (AND). Hidden otherwise. */
  showWhen?: FieldCondition[];
  /** Auto-set this field's value when conditions match (first rule wins). */
  setValueWhen?: SetValueRule[];
  /** Comma-separated field keys for total / formula helpers */
  totalFieldKeys?: string[];
  /** e.g. {{amount}} * 1.08 */
  formulaExpression?: string;
  /** HTTP endpoint for dynamicselect / api display fields */
  apiUrl?: string;
}

export interface EvaluationCriteriaRowValue {
  id: string;
  criteria: string;
  description: string;
  weight: number | '';
  score: number | '';
}

export interface EvaluationCriteriaFieldValue {
  rows: EvaluationCriteriaRowValue[];
}

export interface PricingCriteriaRowValue {
  id: string;
  item: string;
  description: string;
  quantity: number | '';
  unitPrice: number | '';
  unit?: string;
  discount?: number | '';
  tax?: number | '';
}

export interface PricingCriteriaFieldValue {
  rows: PricingCriteriaRowValue[];
}

export interface DateRangeValue {
  from?: string;
  to?: string;
}

export type FormNavigationMode = 'single' | 'stepper' | 'paginated';

export interface FormSettings {
  layoutMode?: LayoutMode;
  columnCount?: ColumnCount;
  /** Print-oriented page preset (drives canvasWidth / canvasHeight). */
  pageSize?: FormPageSizeId;
  canvasWidth?: number;
  canvasHeight?: number;
  canvasScale?: number;
  snapToGrid?: boolean;
  /** How respondents navigate lengthy forms at runtime. */
  navigationMode?: FormNavigationMode;
  /** Fields per page when navigationMode is paginated. */
  fieldsPerPage?: number;
  loadingText?: string;
  successTitle?: string;
  successMessage?: string;
  errorTitle?: string;
  errorMessage?: string;
  cancelConfirm?: string;
  resetConfirm?: string;
  validationMessage?: string;
}

export interface FormSchema {
  fields: FormField[];
  settings: FormSettings;
  /** Stored in JSON when DB `form_type` column is unavailable or as fallback. */
  formType?: string;
}

export const DEFAULT_SETTINGS: FormSettings = {
  layoutMode: 'free',
  columnCount: 2,
  pageSize: 'a4',
  canvasWidth: 794,
  canvasHeight: 1123,
  canvasScale: 1,
  snapToGrid: true,
  navigationMode: 'single',
  fieldsPerPage: 8,
  loadingText: 'Submitting your request...',
  successTitle: 'Submitted',
  successMessage: 'Your request has been submitted for approval.',
  errorTitle: 'Submission failed',
  errorMessage: 'Something went wrong. Please try again.',
  cancelConfirm: 'Discard your changes and leave this form?',
  resetConfirm: 'Clear all entered values?',
  validationMessage: 'Please complete all required fields.',
};

/** Accept legacy (array of fields) or new ({fields, settings}) schema. */
export function parseSchema(raw: unknown): FormSchema {
  if (Array.isArray(raw)) {
    return {
      fields: normalizeFieldBehavior(raw as FormField[]),
      settings: { ...DEFAULT_SETTINGS },
    };
  }
  if (
    raw &&
    typeof raw === 'object' &&
    Array.isArray((raw as FormSchema).fields)
  ) {
    const s = raw as FormSchema;
    return {
      fields: normalizeFieldBehavior(s.fields),
      settings: { ...DEFAULT_SETTINGS, ...(s.settings ?? {}) },
      ...(s.formType ? { formType: s.formType } : {}),
    };
  }
  return { fields: [], settings: { ...DEFAULT_SETTINGS } };
}

function normalizeFieldBehavior(fields: FormField[]): FormField[] {
  return fields.map(
    ({
      showItems,
      buisnessLogic,
      logicalField,
      showInList,
      businessLogic,
      ...field
    }) => ({
      ...field,
      showInList: showInList ?? showItems ?? false,
      businessLogic: businessLogic ?? buisnessLogic ?? logicalField ?? false,
    }),
  );
}

export const FIELD_TYPE_LABELS: Record<FieldType, string> = {
  text: 'Text',
  textarea: 'Long text',
  richtext: 'Rich text',
  url: 'URL',
  email: 'Email',
  phone: 'Phone',
  number: 'Number',
  currency: 'Currency',
  percentage: 'Percentage',
  date: 'Date',
  timestamp: 'Date & time',
  datetime: 'Date & time',
  daterange: 'Date range',
  select: 'Dropdown',
  multiselect: 'Multi-select',
  multicheckbox: 'Multi-select',
  radio: 'Radio',
  checkbox: 'Checkbox',
  toggle: 'Toggle',
  terms: 'Terms',
  user: 'User',
  users: 'Users',
  department: 'Department',
  vendor: 'Vendor',
  group: 'Group',
  manager: 'Manager',
  role: 'Role',
  roles: 'Roles',
  lookup: 'Lookup',
  dynamicselect: 'Dynamic select',
  api: 'API field',
  file: 'File upload',
  signature: 'Signature',
  section: 'Section',
  header: 'Header',
  formheader: 'Form header',
  paragraph: 'Paragraph',
  separator: 'Separator',
  accordion: 'Accordion',
  stepper: 'Step',
  banner: 'Banner',
  alert: 'Alert',
  formula: 'Formula',
  evaluationCriteria: 'Evaluation criteria',
  pricingCriteria: 'Pricing criteria',
  total: 'Total',
  approver: 'Approver',
  reviewer: 'Reviewer',
  button: 'Button',
};

const DECORATIVE_TYPES = new Set<FieldType>([
  'separator',
  'header',
  'formheader',
  'section',
  'paragraph',
  'banner',
  'alert',
  'accordion',
  'stepper',
  'button',
  'formula',
  'total',
  'api',
]);

export function isDecorativeField(type: FieldType): boolean {
  return DECORATIVE_TYPES.has(type);
}

export function defaultLabelPosition(type: FieldType): LabelPosition {
  if (isDecorativeField(type)) return 'top';
  if (
    type === 'checkbox' ||
    type === 'toggle' ||
    type === 'terms' ||
    type === 'radio' ||
    type === 'multicheckbox' ||
    type === 'users' ||
    type === 'roles' ||
    type === 'file' ||
    type === 'phone' ||
    type === 'currency' ||
    type === 'timestamp' ||
    type === 'datetime' ||
    type === 'daterange' ||
    type === 'signature'
  ) {
    return 'top';
  }
  return 'top';
}

/** True if the value for a required field is considered "filled". */
export function isFieldFilled(field: FormField, value: unknown): boolean {
  if (isDecorativeField(field.type)) return true;
  if (field.type === 'checkbox' || field.type === 'terms')
    return value === true;
  if (field.type === 'toggle') {
    const raw = value ?? field.defaultValue;
    return (
      raw === true ||
      raw === false ||
      raw === 'true' ||
      raw === 'false' ||
      raw === '1' ||
      raw === '0' ||
      raw === 'yes' ||
      raw === 'no' ||
      raw === 'on' ||
      raw === 'off'
    );
  }
  if (
    field.type === 'multicheckbox' ||
    field.type === 'multiselect' ||
    field.type === 'users' ||
    field.type === 'roles' ||
    ((field.type === 'vendor' ||
      field.type === 'department' ||
      field.type === 'user' ||
      field.type === 'role' ||
      field.type === 'manager' ||
      field.type === 'approver' ||
      field.type === 'reviewer' ||
      field.type === 'group' ||
      field.type === 'lookup' ||
      field.type === 'dynamicselect') &&
      field.lookupSelection === 'multi')
  ) {
    return Array.isArray(value) && value.length > 0;
  }
  if (field.type === 'daterange') {
    const r = value as DateRangeValue | undefined;
    return !!(r?.from?.trim() && r?.to?.trim());
  }
  if (field.type === 'file') return normalizeFileRefs(value).length > 0;
  if (field.type === 'phone') {
    const v = value as PhoneValue | undefined;
    return !!v?.number?.trim();
  }
  if (field.type === 'richtext') {
    return !isRichTextEmpty(value);
  }
  if (field.type === 'currency') {
    const v = value as CurrencyValue | string | number | undefined;
    if (field.currencyCodeOnly) {
      if (typeof v === 'string') return v.trim().length > 0;
      if (typeof v === 'object' && v !== null && 'currency' in v) {
        return String(v.currency ?? '').trim().length > 0;
      }
      // Matches CurrencyField: empty value still shows field.currencyCode / USD.
      return (
        String(field.currencyCode ?? field.defaultValue ?? '').trim().length > 0
      );
    }
    if (typeof v === 'object' && v !== null && 'amount' in v) {
      return String(v.amount ?? '').trim().length > 0;
    }
    if (typeof v === 'string') return v.trim().length > 0;
    if (typeof v === 'number') return Number.isFinite(v);
    return false;
  }
  if (field.type === 'evaluationCriteria') {
    const rows =
      (value as { rows?: Array<{ criteria?: unknown }> } | undefined)?.rows ??
      [];
    return rows.some((row) => String(row.criteria ?? '').trim().length > 0);
  }
  if (field.type === 'pricingCriteria') {
    const rows =
      (value as { rows?: Array<{ item?: unknown }> } | undefined)?.rows ?? [];
    return rows.some((row) => String(row.item ?? '').trim().length > 0);
  }
  if (
    field.type === 'vendor' ||
    field.type === 'department' ||
    field.type === 'user' ||
    field.type === 'role' ||
    field.type === 'manager' ||
    field.type === 'approver' ||
    field.type === 'reviewer'
  ) {
    if (typeof value === 'object' && value !== null && 'code' in value) {
      return String((value as { code?: unknown }).code ?? '').trim().length > 0;
    }
    if (typeof value === 'string') return value.trim().length > 0;
    return false;
  }
  if (field.type === 'signature') {
    return typeof value === 'string' && value.length > 500;
  }
  if (value === undefined || value === null) return false;
  if (typeof value === 'string') return value.trim().length > 0;
  if (typeof value === 'object') return false;
  return true;
}

/**
 * Money amounts must be &gt; 0 when present.
 * Covers full currency fields and number fields keyed/labelled as budget/amount.
 * Code-only currency pickers and empty values skip this (required handles empty).
 */
export function currencyAmountMustBePositive(
  field: FormField,
  value: unknown,
): boolean {
  const isCurrencyAmount = field.type === 'currency' && !field.currencyCodeOnly;
  const key =
    `${field.fieldKey ?? ''} ${field.id} ${field.label}`.toLowerCase();
  const isBudgetNumber = field.type === 'number' && /budget|amount/.test(key);
  if (!isCurrencyAmount && !isBudgetNumber) return true;
  if (!isFieldFilled(field, value)) return true;
  const raw = isCurrencyAmount ? currencyAmount(value) : String(value ?? '');
  const n = Number(String(raw).replace(/,/g, '').trim());
  return Number.isFinite(n) && n > 0;
}

function fieldIdentityBlob(field: FormField): string {
  return `${field.fieldKey ?? ''} ${field.id} ${field.label}`.toLowerCase();
}

export function isMinimumBudgetField(field: FormField): boolean {
  return /minimum[_\s-]*budget|\bmin[_\s-]*budget\b/.test(
    fieldIdentityBlob(field),
  );
}

export function isMaximumBudgetField(field: FormField): boolean {
  return /maximum[_\s-]*budget|\bmax[_\s-]*budget\b/.test(
    fieldIdentityBlob(field),
  );
}

function numericFieldAmount(field: FormField, value: unknown): number | null {
  if (!isFieldFilled(field, value)) return null;
  const raw =
    field.type === 'currency' && !field.currencyCodeOnly
      ? currencyAmount(value)
      : String(value ?? '');
  const n = Number(String(raw).replace(/,/g, '').trim());
  return Number.isFinite(n) ? n : null;
}

/**
 * When both min and max budget are filled, max must be &gt; min.
 * Returns the maximum-budget field id when invalid; otherwise null.
 */
export function maximumBudgetRangeErrorFieldId(
  fields: FormField[],
  values: Record<string, unknown>,
): string | null {
  const minField = fields.find(isMinimumBudgetField);
  const maxField = fields.find(isMaximumBudgetField);
  if (!minField || !maxField) return null;
  if (
    !isFieldVisible(minField, fields, values) ||
    !isFieldVisible(maxField, fields, values)
  ) {
    return null;
  }
  const min = numericFieldAmount(minField, values[minField.id]);
  const max = numericFieldAmount(maxField, values[maxField.id]);
  if (min == null || max == null) return null;
  return max > min ? null : maxField.id;
}

export function isFormValid(
  fields: FormField[],
  values: Record<string, unknown>,
): boolean {
  const rangeErrorId = maximumBudgetRangeErrorFieldId(fields, values);
  return fields.every((f) => {
    if (!isFieldVisible(f, fields, values)) return true;
    if (f.required && !isFieldFilled(f, values[f.id])) return false;
    if (!currencyAmountMustBePositive(f, values[f.id])) return false;
    if (rangeErrorId && f.id === rangeErrorId) return false;
    return true;
  });
}
