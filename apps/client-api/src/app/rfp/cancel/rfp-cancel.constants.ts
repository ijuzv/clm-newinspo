import { SUBMISSION_APPROVAL_STATUS } from '@clm/workflow';
import {
  EVALUATION_APPROVAL_STATUS,
  PROPOSAL_STATUS,
} from '../../proposal-evaluation/proposal-evaluation.constants.js';
import { RFP_DETAIL_TAB_TYPES } from '../detail/constants/tab-types.js';
import { RFP_STATUS } from '../rfp-status.js';

/** Body `type` — re-checked against actor; never trusted alone. */
export const RFP_CANCEL_TYPE = {
  REQUESTOR: 'requestor',
  FINAL_APPROVER: 'finalApprover',
} as const;

export type RfpCancelType =
  (typeof RFP_CANCEL_TYPE)[keyof typeof RFP_CANCEL_TYPE];

export const RFP_CANCEL_TYPE_VALUES = Object.values(RFP_CANCEL_TYPE);

export function isRfpCancelType(value: unknown): value is RfpCancelType {
  return (
    typeof value === 'string' &&
    (RFP_CANCEL_TYPE_VALUES as string[]).includes(value)
  );
}

export const RFP_CANCEL_TAB = {
  REQUESTOR: RFP_DETAIL_TAB_TYPES.MY_REQUEST,
  FINAL_APPROVER: RFP_DETAIL_TAB_TYPES.APPROVE_LIST,
} as const;

/** Requestor may cancel in these parent statuses (not draft / awarded / cancelled). */
export const RFP_REQUESTOR_CANCEL_STATUSES = [
  RFP_STATUS.PENDING_APPROVAL,
  RFP_STATUS.REFER_BACK,
  RFP_STATUS.PUBLISHED,
  RFP_STATUS.OPEN,
  RFP_STATUS.CLOSED,
  RFP_STATUS.NO_PROPOSALS_RECEIVED,
  RFP_STATUS.UNDER_EVALUATION,
] as const;

export type RfpRequestorCancelStatus =
  (typeof RFP_REQUESTOR_CANCEL_STATUSES)[number];

export function isRfpRequestorCancelStatus(
  status: string,
): status is RfpRequestorCancelStatus {
  return (RFP_REQUESTOR_CANCEL_STATUSES as readonly string[]).includes(status);
}

/**
 * Live workflow rows still in a queue. Deactivate these on cancel so they leave
 * My Approvals; leave approved/rejected rows active for the workflow stepper.
 */
export const RFP_CANCEL_LIVE_APPROVAL_STATUSES = [
  SUBMISSION_APPROVAL_STATUS.PENDING,
  SUBMISSION_APPROVAL_STATUS.UPCOMING,
  SUBMISSION_APPROVAL_STATUS.REFER_BACK,
  SUBMISSION_APPROVAL_STATUS.ESIGN_INITIATED,
] as const;

export const RFP_CANCEL_LIVE_EVAL_ROW_STATUSES = [
  EVALUATION_APPROVAL_STATUS.PENDING,
  EVALUATION_APPROVAL_STATUS.UPCOMING,
  EVALUATION_APPROVAL_STATUS.UNDER_REVIEW,
  EVALUATION_APPROVAL_STATUS.DRAFT,
] as const;

/** Proposals that never completed a submit — exclude from cancel vendor mail. */
export const RFP_CANCEL_SKIP_PROPOSAL_STATUSES = [
  PROPOSAL_STATUS.DRAFT,
  PROPOSAL_STATUS.OPEN,
  PROPOSAL_STATUS.WITHDRAWN,
  PROPOSAL_STATUS.DECLINED,
  PROPOSAL_STATUS.CANCELLED,
] as const;

/** Live proposal rows flipped to cancelled when the parent RFP is cancelled. */
export const RFP_CANCEL_PROPOSAL_STATUSES = [
  PROPOSAL_STATUS.DRAFT,
  PROPOSAL_STATUS.OPEN,
  PROPOSAL_STATUS.SUBMITTED,
  PROPOSAL_STATUS.UNDER_REVIEW,
  PROPOSAL_STATUS.NEED_CLARIFICATION,
] as const;

export const RFP_CANCEL_ERROR = {
  ALREADY_CANCELLED: 'RFP is already cancelled',
  NOT_ALLOWED: 'You cannot cancel this RFP',
  COMMENTS_REQUIRED: 'comments is required',
  INVALID_TYPE: 'type must be requestor or finalApprover',
  INVALID_TAB: 'tabType does not match cancel type',
} as const;

export const RFP_CANCEL_MAIL_SEGMENT = {
  NONE: 'none',
  PENDING_PUBLISH: 'pending_publish',
  REFER_BACK: 'refer_back',
  INVITED_VENDORS: 'invited_vendors',
  SUBMITTED_VENDORS_AND_EVAL: 'submitted_vendors_and_eval',
  SUBMITTED_VENDORS: 'submitted_vendors',
} as const;

export type RfpCancelMailSegment =
  (typeof RFP_CANCEL_MAIL_SEGMENT)[keyof typeof RFP_CANCEL_MAIL_SEGMENT];

export const RFP_CANCEL_WORKFLOW_SCOPE = {
  PUBLISH: 'publish',
  EVAL: 'eval',
} as const;

export type RfpCancelWorkflowScope =
  (typeof RFP_CANCEL_WORKFLOW_SCOPE)[keyof typeof RFP_CANCEL_WORKFLOW_SCOPE];
