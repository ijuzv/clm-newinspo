import { RFP_STATUS } from '../rfp-status.js';
import {
  RFP_CANCEL_MAIL_SEGMENT,
  RFP_CANCEL_TYPE,
  RFP_CANCEL_WORKFLOW_SCOPE,
  type RfpCancelMailSegment,
  type RfpCancelType,
  type RfpCancelWorkflowScope,
} from './rfp-cancel.constants.js';

export function resolveCancelMailSegment(
  actorType: RfpCancelType,
  rfpStatus: string,
): RfpCancelMailSegment {
  if (actorType === RFP_CANCEL_TYPE.FINAL_APPROVER) {
    return RFP_CANCEL_MAIL_SEGMENT.SUBMITTED_VENDORS;
  }
  switch (rfpStatus) {
    case RFP_STATUS.PENDING_APPROVAL:
      return RFP_CANCEL_MAIL_SEGMENT.PENDING_PUBLISH;
    case RFP_STATUS.REFER_BACK:
      return RFP_CANCEL_MAIL_SEGMENT.REFER_BACK;
    case RFP_STATUS.OPEN:
    case RFP_STATUS.NO_PROPOSALS_RECEIVED:
      return RFP_CANCEL_MAIL_SEGMENT.INVITED_VENDORS;
    case RFP_STATUS.CLOSED:
      return RFP_CANCEL_MAIL_SEGMENT.SUBMITTED_VENDORS_AND_EVAL;
    case RFP_STATUS.UNDER_EVALUATION:
      return RFP_CANCEL_MAIL_SEGMENT.SUBMITTED_VENDORS_AND_EVAL;
    default:
      return RFP_CANCEL_MAIL_SEGMENT.NONE;
  }
}

export function resolveCancelWorkflowScope(
  rfpStatus: string,
): RfpCancelWorkflowScope | null {
  if (
    rfpStatus === RFP_STATUS.PENDING_APPROVAL ||
    rfpStatus === RFP_STATUS.REFER_BACK
  ) {
    return RFP_CANCEL_WORKFLOW_SCOPE.PUBLISH;
  }
  if (rfpStatus === RFP_STATUS.UNDER_EVALUATION) {
    return RFP_CANCEL_WORKFLOW_SCOPE.EVAL;
  }
  return null;
}
