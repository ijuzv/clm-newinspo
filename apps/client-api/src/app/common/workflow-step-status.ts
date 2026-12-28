import { SUBMISSION_APPROVAL_STATUS } from '@clm/workflow';

/** UI workflow strip status shared by RFP and proposal steppers. */
export type WorkflowStepUiStatus =
  | 'pending'
  | 'in_progress'
  | 'completed'
  | 'rejected';

/** Map submissionApprovals.approvalStatus → UI step status. */
export function mapApprovalStatus(status: string): WorkflowStepUiStatus {
  if (status === SUBMISSION_APPROVAL_STATUS.APPROVED) return 'completed';
  if (status === SUBMISSION_APPROVAL_STATUS.REJECT) return 'rejected';
  if (
    status === SUBMISSION_APPROVAL_STATUS.PENDING ||
    status === SUBMISSION_APPROVAL_STATUS.ESIGN_INITIATED ||
    status === SUBMISSION_APPROVAL_STATUS.REFER_BACK
  ) {
    return 'in_progress';
  }
  return 'pending';
}
