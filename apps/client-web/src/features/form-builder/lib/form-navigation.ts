import {
  currencyAmountMustBePositive,
  getVisibleFields,
  isFieldFilled,
  isFieldVisible,
  maximumBudgetRangeErrorFieldId,
  type FormField,
  type FormNavigationMode,
  type FormSettings,
} from './form-types.js';

export interface FormNavStep {
  id: string;
  title: string;
  subtitle?: string;
  fields: FormField[];
}

export function getNavigationMode(settings: FormSettings): FormNavigationMode {
  return settings.navigationMode ?? 'single';
}

/** Split fields into steps using `stepper` markers (marker label = step title). */
export function groupFieldsByStepper(fields: FormField[]): FormNavStep[] {
  const steps: FormNavStep[] = [];
  let current: FormNavStep = { id: 'step-start', title: 'Details', fields: [] };

  for (const field of fields) {
    if (field.type === 'stepper') {
      if (current.fields.length > 0) steps.push(current);
      current = {
        id: field.id,
        title: field.label?.trim() || `Step ${steps.length + 1}`,
        subtitle: field.subtitle,
        fields: [],
      };
    } else {
      current.fields.push(field);
    }
  }
  steps.push(current);
  return steps.filter((s) => s.fields.length > 0);
}

/** Chunk visible fields into fixed-size pages. */
export function paginateFields(
  fields: FormField[],
  perPage: number,
): FormNavStep[] {
  const size = Math.max(1, perPage);
  const pages: FormNavStep[] = [];
  for (let i = 0; i < fields.length; i += size) {
    const chunk = fields.slice(i, i + size);
    pages.push({
      id: `page-${pages.length}`,
      title: `Page ${pages.length + 1}`,
      fields: chunk,
    });
  }
  return pages.length ? pages : [{ id: 'page-0', title: 'Page 1', fields: [] }];
}

export function buildNavigationSteps(
  fields: FormField[],
  settings: FormSettings,
  values: Record<string, unknown>,
): FormNavStep[] {
  const mode = getNavigationMode(settings);
  const visible = getVisibleFields(fields, values);
  if (mode === 'stepper') return groupFieldsByStepper(visible);
  if (mode === 'paginated') {
    return paginateFields(visible, settings.fieldsPerPage ?? 8);
  }
  return [{ id: 'all', title: 'Form', fields: visible }];
}

export function isStepValid(
  stepFields: FormField[],
  allFields: FormField[],
  values: Record<string, unknown>,
): boolean {
  const rangeErrorId = maximumBudgetRangeErrorFieldId(allFields, values);
  return stepFields.every((f) => {
    if (!isFieldVisible(f, allFields, values)) return true;
    if (f.required && !isFieldFilled(f, values[f.id])) return false;
    if (!currencyAmountMustBePositive(f, values[f.id])) return false;
    if (rangeErrorId && f.id === rangeErrorId) return false;
    return true;
  });
}
