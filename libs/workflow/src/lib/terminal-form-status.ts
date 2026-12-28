import {
  FORM_SUBMISSION_STATUS,
  type FormSubmissionStatus,
} from './constants/status.js';

export type CounterpartySignMeta = {
  counterPartySignRequired: boolean;
};

/**
 * Form status after the last approval level completes (level e-sign disabled).
 * DocuSeal / level e-sign paths are handled separately.
 * No counterparty → executed. Counterparty opted → completed (wait for CP sign).
 */
export function resolveFormStatusAfterFinalApproval(
  meta: CounterpartySignMeta,
): FormSubmissionStatus {
  if (!meta.counterPartySignRequired) {
    return FORM_SUBMISSION_STATUS.EXECUTED;
  }
  return FORM_SUBMISSION_STATUS.COMPLETED;
}
