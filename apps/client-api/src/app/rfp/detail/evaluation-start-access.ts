import { RFP_STATUS, RFP_VENDOR_INVITATION_STATUS } from '../rfp-status.js';
import { RFP_DETAIL_TAB_TYPES, type RfpDetailTabType } from './constants/tab-types.js';
import { PROPOSAL_STATUS } from '../../proposal-evaluation/proposal-evaluation.constants.js';

/** Invitation statuses that mean the vendor has not submitted and has not declined. */
export const PENDING_EVAL_INVITATION_STATUSES = new Set<string>([
  RFP_VENDOR_INVITATION_STATUS.INVITED,
  RFP_VENDOR_INVITATION_STATUS.VIEWED,
]);

export type EvaluationStartVendorInput = {
  name: string;
  status: string | null;
};

export type EvaluationStartAccessInput = {
  tabType: RfpDetailTabType;
  actorProfileId: string;
  createdBy: string | null;
  rfpStatus: string | null;
  /** Active proposal statuses for this RFP. */
  proposalStatuses: Array<string | null>;
  /** Active invitations (name + invitation status). */
  invitations: EvaluationStartVendorInput[];
};

export type EvaluationStartAccessOutput = {
  canStartEvaluationWorkflow: boolean;
  isEvaluationWorkflowWarning: boolean;
  evaluationWorkflowWarningMessage: string | null;
};

export function countSubmittedProposals(
  proposalStatuses: Array<string | null>,
): number {
  return proposalStatuses.filter((s) => s === PROPOSAL_STATUS.SUBMITTED).length;
}

export function pendingEvaluationVendors(
  invitations: EvaluationStartVendorInput[],
): EvaluationStartVendorInput[] {
  return invitations.filter(
    (inv) => inv.status != null && PENDING_EVAL_INVITATION_STATUSES.has(inv.status),
  );
}

/**
 * My Request + requestor + open + ≥1 submitted proposal.
 * Warning when any vendor invitation is still invited/viewed (declined ignored).
 */
export function resolveEvaluationStartAccess(
  input: EvaluationStartAccessInput,
): EvaluationStartAccessOutput {
  const submittedCount = countSubmittedProposals(input.proposalStatuses);
  const canStartEvaluationWorkflow =
    input.tabType === RFP_DETAIL_TAB_TYPES.MY_REQUEST &&
    input.createdBy === input.actorProfileId &&
    input.rfpStatus === RFP_STATUS.OPEN &&
    submittedCount >= 1;

  if (!canStartEvaluationWorkflow) {
    return {
      canStartEvaluationWorkflow: false,
      isEvaluationWorkflowWarning: false,
      evaluationWorkflowWarningMessage: null,
    };
  }

  const pending = pendingEvaluationVendors(input.invitations);
  if (pending.length === 0) {
    return {
      canStartEvaluationWorkflow: true,
      isEvaluationWorkflowWarning: false,
      evaluationWorkflowWarningMessage: null,
    };
  }

  const names = pending.map((v) => v.name.trim() || 'Unknown vendor');
  const nameList =
    names.length === 1
      ? names[0]
      : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;

  return {
    canStartEvaluationWorkflow: true,
    isEvaluationWorkflowWarning: true,
    evaluationWorkflowWarningMessage:
      `${nameList} ${names.length === 1 ? 'has' : 'have'} not submitted a proposal yet ` +
      `(invitation still invited/viewed). Do you want to start the proposal evaluation workflow anyway? ` +
      `After it starts, those vendors will no longer be able to submit.`,
  };
}
