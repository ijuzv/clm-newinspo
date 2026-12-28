import { FORM_SUBMISSION_STATUS } from '@clm/workflow';

/**
 * Mid-level requestor `approved` mail: level done and workflow still in flight.
 * Skip while e-sign is in progress (mail fires after sign + next level opens).
 * Skip terminal statuses (those use completed / executed templates).
 */
export function shouldSendMidLevelApprovedToRequestor(
  formStatus: string,
): boolean {
  if (formStatus === FORM_SUBMISSION_STATUS.ESIGN_INITIATED) return false;
  if (formStatus === FORM_SUBMISSION_STATUS.COMPLETED) return false;
  if (formStatus === FORM_SUBMISSION_STATUS.EXECUTED) return false;
  if (formStatus === FORM_SUBMISSION_STATUS.APPROVED) return false;
  return true;
}
