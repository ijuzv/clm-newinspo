import type {
  FieldOptionItemDto,
  FormFieldDto,
  FormSchemaDto,
  FormSettingsDto,
} from './dto/index.js';

function getOptionItems(field: FormFieldDto): FieldOptionItemDto[] {
  if (field.optionItems?.length) return field.optionItems;
  return (field.options ?? []).map((option) => ({
    label: option,
    value: option,
  }));
}

function slugify(value: string): string {
  return (
    value
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'form'
  );
}

export function buildFormCode(title: string, explicit?: string): string {
  if (explicit?.trim()) return explicit.trim().slice(0, 50);
  const base = slugify(title).slice(0, 40);
  const suffix = Date.now().toString(36);
  return `${base}_${suffix}`.slice(0, 50);
}

export function resolveFormTypeCode(
  schema: FormSchemaDto,
  formType: string,
): string {
  return (formType || schema.formType || 'contract').trim().toLowerCase();
}

export function mapTemplateSettings(settings: FormSettingsDto = {}) {
  return {
    layoutMode: settings.layoutMode ?? null,
    columnCount: settings.columnCount ?? null,
    canvasWidth: settings.canvasWidth ?? null,
    canvasHeight: settings.canvasHeight ?? null,
    canvasScale: settings.canvasScale ?? null,
    snapToGrid: settings.snapToGrid ?? null,
    loadingText: settings.loadingText ?? null,
    successTitle: settings.successTitle ?? null,
    successMessage: settings.successMessage ?? null,
    cancelConfirm: settings.cancelConfirm ?? null,
    errorTitle: settings.errorTitle ?? null,
    errorMessage: settings.errorMessage ?? null,
    resetConfirm: settings.resetConfirm ?? null,
    validationMessage: settings.validationMessage ?? null,
  };
}

export function mapFieldRow(field: FormFieldDto, sortOrder: number) {
  return {
    type: field.type ?? null,
    label: field.label ?? null,
    fieldKey: field.fieldKey?.trim() || field.id,
    required: field.required ?? false,
    sortOrder,
    placeholder: field.placeholder ?? null,
    helpText: field.helpText ?? null,
    readOnly: field.readOnly ?? false,
    showInList: field.showInList ?? false,
    businessLogic: field.businessLogic ?? false,
    defaultValue: field.defaultValue ?? null,
    labelColor: field.labelColor ?? null,
    valueColor: field.valueColor ?? null,
    optionLayout: field.optionLayout ?? null,
    colSpan: field.colSpan ?? null,
    fieldAlign: field.fieldAlign ?? null,
    minLength: field.minLength ?? null,
    maxLength: field.maxLength ?? null,
    minValue: field.min != null ? String(field.min) : null,
    maxValue: field.max != null ? String(field.max) : null,
    stepValue: field.step != null ? Math.trunc(field.step) : null,
    dateFormat: field.dateFormat ?? null,
    timestampFormat: field.timestampFormat ?? null,
    defaultCountryIso: field.defaultCountryIso ?? null,
    currencyCode: field.currencyCode ?? null,
    x: field.x ?? null,
    y: field.y ?? null,
    width: field.width ?? null,
    height: field.height ?? null,
    accept: field.accept ?? null,
    maxSizeMb: field.maxSizeMB != null ? Math.trunc(field.maxSizeMB) : null,
    multipleFiles: field.multiple ?? false,
    termsText: field.termsText ?? null,
    action: field.action ?? null,
    variant: field.variant ?? null,
    subtitle: field.subtitle ?? null,
    metaText: field.metaText ?? null,
    imageUrl: field.imageUrl ?? null,
    bannerColor: field.bannerColor ?? null,
    bannerVariant: field.bannerVariant ?? null,
    requireValid: field.requireValid ?? false,
    redirectLink: field.apiUrl ?? null,
    lookupSelection: field.lookupSelection ?? null,
  };
}

function parseOptionalNumber(
  value: string | null | undefined,
): number | undefined {
  if (value == null || value === '') return undefined;
  const n = Number(value);
  return Number.isFinite(n) ? n : undefined;
}

export type DbFieldForAssemble = {
  id: string;
  type: string | null;
  label: string | null;
  fieldKey: string | null;
  required: boolean | null;
  placeholder: string | null;
  helpText: string | null;
  readOnly: boolean | null;
  showInList: boolean;
  businessLogic: boolean;
  defaultValue: string | null;
  labelColor: string | null;
  valueColor: string | null;
  optionLayout: string | null;
  colSpan: number | null;
  fieldAlign: string | null;
  minLength: number | null;
  maxLength: number | null;
  minValue: string | null;
  maxValue: string | null;
  stepValue: number | null;
  dateFormat: string | null;
  timestampFormat: string | null;
  defaultCountryIso: string | null;
  currencyCode: string | null;
  x: number | null;
  y: number | null;
  width: number | null;
  height: number | null;
  accept: string | null;
  maxSizeMb: number | null;
  multipleFiles: boolean | null;
  termsText: string | null;
  action: string | null;
  variant: string | null;
  subtitle: string | null;
  metaText: string | null;
  imageUrl: string | null;
  bannerColor: string | null;
  bannerVariant: string | null;
  requireValid: boolean | null;
  redirectLink: string | null;
  lookupSelection: string | null;
  inputOptions: Array<{
    optionValue: string;
    optionLabel: string | null;
    displayOrder: number;
  }>;
  dependenciesAsTarget: Array<{
    sourceFieldId: string;
    operator: string;
    value: string;
    sortOrder: number;
  }>;
  setValueRules: Array<{
    ruleValue: string;
    sortOrder: number;
    conditions: Array<{
      fieldId: string;
      operator: string;
      value: string;
      sortOrder: number;
    }>;
  }>;
};

export function mapDbFieldToDto(field: DbFieldForAssemble): FormFieldDto {
  const optionItems = field.inputOptions.map((o) => ({
    label: o.optionLabel?.trim() || o.optionValue,
    value: o.optionValue,
  }));

  const dto: FormFieldDto = {
    id: field.id,
    type: field.type ?? 'text',
    label: field.label ?? '',
    fieldKey: field.fieldKey ?? undefined,
    required: field.required ?? undefined,
    placeholder: field.placeholder ?? undefined,
    helpText: field.helpText ?? undefined,
    readOnly: field.readOnly ?? undefined,
    defaultValue: field.defaultValue ?? undefined,
    labelColor: field.labelColor ?? undefined,
    valueColor: field.valueColor ?? undefined,
    optionLayout: field.optionLayout ?? undefined,
    colSpan: field.colSpan ?? undefined,
    fieldAlign: field.fieldAlign ?? undefined,
    minLength: field.minLength ?? undefined,
    maxLength: field.maxLength ?? undefined,
    min: parseOptionalNumber(field.minValue),
    max: parseOptionalNumber(field.maxValue),
    step: field.stepValue ?? undefined,
    dateFormat: field.dateFormat ?? undefined,
    timestampFormat: field.timestampFormat ?? undefined,
    defaultCountryIso: field.defaultCountryIso ?? undefined,
    currencyCode: field.currencyCode ?? undefined,
    x: field.x ?? undefined,
    y: field.y ?? undefined,
    width: field.width ?? undefined,
    height: field.height ?? undefined,
    accept: field.accept ?? undefined,
    maxSizeMB: field.maxSizeMb ?? undefined,
    multiple: field.multipleFiles ?? undefined,
    termsText: field.termsText ?? undefined,
    action: field.action ?? undefined,
    variant: field.variant ?? undefined,
    subtitle: field.subtitle ?? undefined,
    metaText: field.metaText ?? undefined,
    imageUrl: field.imageUrl ?? undefined,
    bannerColor: field.bannerColor ?? undefined,
    bannerVariant: field.bannerVariant ?? undefined,
    requireValid: field.requireValid ?? undefined,
    apiUrl: field.redirectLink ?? undefined,
    showInList: field.showInList || undefined,
    businessLogic: field.businessLogic || undefined,
    lookupSelection:
      field.lookupSelection === 'multi' || field.lookupSelection === 'single'
        ? field.lookupSelection
        : undefined,
  };

  if (optionItems.length) {
    dto.optionItems = optionItems;
    dto.options = optionItems.map((o) => o.value);
  }

  if (field.dependenciesAsTarget.length) {
    dto.showWhen = field.dependenciesAsTarget.map((d) => ({
      fieldId: d.sourceFieldId,
      operator: d.operator,
      value: d.value,
    }));
  }

  if (field.setValueRules.length) {
    dto.setValueWhen = field.setValueRules.map((rule) => ({
      value: rule.ruleValue,
      when: rule.conditions.map((c) => ({
        fieldId: c.fieldId,
        operator: c.operator,
        value: c.value,
      })),
    }));
  }

  return dto;
}

export function mapTemplateSettingsToDto(template: {
  layoutMode: string | null;
  columnCount: number | null;
  canvasWidth: number | null;
  canvasHeight: number | null;
  canvasScale: number | null;
  snapToGrid: boolean | null;
  loadingText: string | null;
  successTitle: string | null;
  successMessage: string | null;
  cancelConfirm: string | null;
  errorTitle: string | null;
  errorMessage: string | null;
  resetConfirm: string | null;
  validationMessage: string | null;
}): FormSettingsDto {
  return {
    layoutMode: template.layoutMode ?? undefined,
    columnCount: template.columnCount ?? undefined,
    canvasWidth: template.canvasWidth ?? undefined,
    canvasHeight: template.canvasHeight ?? undefined,
    canvasScale: template.canvasScale ?? undefined,
    snapToGrid: template.snapToGrid ?? undefined,
    loadingText: template.loadingText ?? undefined,
    successTitle: template.successTitle ?? undefined,
    successMessage: template.successMessage ?? undefined,
    cancelConfirm: template.cancelConfirm ?? undefined,
    errorTitle: template.errorTitle ?? undefined,
    errorMessage: template.errorMessage ?? undefined,
    resetConfirm: template.resetConfirm ?? undefined,
    validationMessage: template.validationMessage ?? undefined,
  };
}

export { getOptionItems, slugify };
