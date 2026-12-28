export type FormTemplateStatus = 'draft' | 'submitted' | 'published';

export interface FieldConditionDto {
  fieldId: string;
  operator: string;
  value?: string;
}

export interface SetValueRuleDto {
  value: string;
  when: FieldConditionDto[];
}

export interface FieldOptionItemDto {
  label: string;
  value: string;
}

export interface FormFieldDto {
  id: string;
  type: string;
  label: string;
  fieldKey?: string;
  required?: boolean;
  placeholder?: string;
  helpText?: string;
  readOnly?: boolean;
  showInList?: boolean;
  businessLogic?: boolean;
  defaultValue?: string;
  labelColor?: string;
  valueColor?: string;
  options?: string[];
  optionItems?: FieldOptionItemDto[];
  optionLayout?: string;
  colSpan?: number;
  fieldAlign?: string;
  minLength?: number;
  maxLength?: number;
  min?: number;
  max?: number;
  step?: number;
  dateFormat?: string;
  timestampFormat?: string;
  defaultCountryIso?: string;
  currencyCode?: string;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  accept?: string;
  maxSizeMB?: number;
  multiple?: boolean;
  termsText?: string;
  action?: string;
  variant?: string;
  subtitle?: string;
  metaText?: string;
  imageUrl?: string;
  bannerColor?: string;
  bannerVariant?: string;
  requireValid?: boolean;
  showWhen?: FieldConditionDto[];
  setValueWhen?: SetValueRuleDto[];
  apiUrl?: string;
  lookupSelection?: 'single' | 'multi';
}

export interface FormSettingsDto {
  layoutMode?: string;
  columnCount?: number;
  canvasWidth?: number;
  canvasHeight?: number;
  canvasScale?: number;
  snapToGrid?: boolean;
  loadingText?: string;
  successTitle?: string;
  successMessage?: string;
  errorTitle?: string;
  errorMessage?: string;
  cancelConfirm?: string;
  resetConfirm?: string;
  validationMessage?: string;
}

export interface FormSchemaDto {
  fields: FormFieldDto[];
  settings: FormSettingsDto;
  formType?: string;
}

export class SaveFormTemplateRequestDto {
  id?: string;
  title!: string;
  description?: string | null;
  schema!: FormSchemaDto;
  approver_id?: string | null;
  form_type!: string;
  status!: FormTemplateStatus;
  form_code?: string;
}
