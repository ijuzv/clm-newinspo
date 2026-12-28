export const DEFAULT_FORM_TYPE = 'general';
export const CONTRACT_FORM_TYPE = 'contract';
export const RFP_FORM_TYPE = 'rfp';
export const PROPOSALS_FORM_TYPE = 'proposals';
export const QUESTIONNAIRE_FORM_TYPE = 'questionnaire';
export const EVALUATION_FORM_TYPE = 'evaluation';
/** Legacy typo from V74 seed — normalize to `evaluation` on load/save. */
export const LEGACY_EVALUATION_FORM_TYPE = 'evoluation';

/** Static fallback labels when API options are not loaded. */
export const FORM_TYPES = [
  { value: 'general', label: 'General' },
  { value: 'hr', label: 'HR & People' },
  { value: 'finance', label: 'Finance & Procurement' },
  { value: 'it', label: 'IT & Access' },
  { value: 'operations', label: 'Operations' },
  { value: 'legal', label: 'Legal & Compliance' },
  { value: CONTRACT_FORM_TYPE, label: 'Contract' },
  { value: RFP_FORM_TYPE, label: 'RFP' },
  { value: PROPOSALS_FORM_TYPE, label: 'Proposals' },
  { value: EVALUATION_FORM_TYPE, label: 'Evaluation' },
  { value: QUESTIONNAIRE_FORM_TYPE, label: 'Questionnaire' },
] as const;

export type FormType = string;

export function normalizeFormType(value: string): string {
  const code = value.trim().toLowerCase();
  if (code === LEGACY_EVALUATION_FORM_TYPE) return EVALUATION_FORM_TYPE;
  return value.trim();
}

export function isContractFormType(value: string | null | undefined): boolean {
  return value?.trim().toLowerCase() === CONTRACT_FORM_TYPE;
}

export function isRfpFormType(value: string | null | undefined): boolean {
  return value?.trim().toLowerCase() === RFP_FORM_TYPE;
}

export function isProposalsFormType(value: string | null | undefined): boolean {
  return value?.trim().toLowerCase() === PROPOSALS_FORM_TYPE;
}

export function isEvaluationFormType(value: string | null | undefined): boolean {
  const code = value?.trim().toLowerCase();
  return (
    code === EVALUATION_FORM_TYPE || code === LEGACY_EVALUATION_FORM_TYPE
  );
}

export function isQuestionnaireFormType(
  value: string | null | undefined,
): boolean {
  return value?.trim().toLowerCase() === QUESTIONNAIRE_FORM_TYPE;
}

export function formTypeLabel(value: string | null | undefined): string {
  const code = value ? normalizeFormType(value) : value;
  return FORM_TYPES.find((t) => t.value === code)?.label ?? code ?? 'General';
}

export function isDraftStatus(status: string | null | undefined): boolean {
  return status === 'draft';
}

/** Prefer schema.formType, then DB column, then default. */
export function resolveFormType(
  schema: unknown,
  dbFormType?: string | null,
): FormType {
  if (schema && typeof schema === 'object' && !Array.isArray(schema)) {
    const ft = (schema as { formType?: string }).formType?.trim();
    if (ft) return normalizeFormType(ft);
  }
  if (dbFormType?.trim()) return normalizeFormType(dbFormType);
  return DEFAULT_FORM_TYPE;
}
