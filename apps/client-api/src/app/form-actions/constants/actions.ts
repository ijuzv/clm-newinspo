/**
 * Form-action API — high-level v1.
 *
 * Single POST /api/form-actions dispatches approve | reject | referBack | completeStep.
 * Will be refined from product / QA feedback; prefer clear TODOs over clever abstractions.
 */

export const FORM_ACTIONS = {
  APPROVE: 'approve',
  REJECT: 'reject',
  REFER_BACK: 'referBack',
  COMPLETE_STEP: 'completeStep',
} as const;

export type FormActionType = (typeof FORM_ACTIONS)[keyof typeof FORM_ACTIONS];

export const FORM_ACTION_VALUES = Object.values(FORM_ACTIONS);

export function isFormActionType(value: unknown): value is FormActionType {
  return (
    typeof value === 'string' &&
    (FORM_ACTION_VALUES as string[]).includes(value)
  );
}
