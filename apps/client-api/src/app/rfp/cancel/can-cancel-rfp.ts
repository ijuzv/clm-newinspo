import type { RequestorManagerIds } from '@clm/workflow';
import type { AdminDelegatorBucket } from '../../delegation/delegation.access.js';
import type { DelegationContext } from '../../delegation/delegation.types.js';
import type { ActorBucket } from '../../form-detail/tab-access/tab-access.js';
import { canCancelRfpViaProposalEvalAccess } from '../../proposal-evaluation/proposal-eval-access.js';
import {
  isEvalApproverOnProposal,
  type EvalApprovalForView,
} from '../rfp-clarifications.js';
import type { RfpDetailTabType } from '../detail/constants/tab-types.js';
import { RFP_STATUS } from '../rfp-status.js';
import {
  RFP_CANCEL_TAB,
  isRfpRequestorCancelStatus,
} from './rfp-cancel.constants.js';

export type CancelPendingEval = EvalApprovalForView & {
  id?: string;
  approvalStatus?: string;
  isFinalApprover: boolean;
  delegateUserId?: string | null;
};

export function canCancelRfpForRequestor(input: {
  tabType: RfpDetailTabType;
  rfpStatus: string;
  createdBy: string | null;
  actor: ActorBucket;
}): boolean {
  if (input.tabType !== RFP_CANCEL_TAB.REQUESTOR) return false;
  if (!input.createdBy || input.createdBy !== input.actor.profileId) {
    return false;
  }
  return isRfpRequestorCancelStatus(input.rfpStatus);
}

/**
 * Approve-list + under_evaluation + pending eval is the final level +
 * tenant admin, final-approver role, or delegate (shared eval access).
 */
export function canCancelRfpForFinalApprover(input: {
  tabType: RfpDetailTabType;
  rfpStatus: string;
  actor: ActorBucket;
  requestorManagers?: RequestorManagerIds | null;
  pendingEval?: CancelPendingEval | null;
  delegationEnabled?: boolean;
  delegationCtx?: DelegationContext | null;
  adminDelegatorBuckets?: AdminDelegatorBucket[];
}): boolean {
  if (input.tabType !== RFP_CANCEL_TAB.FINAL_APPROVER) return false;
  if (input.rfpStatus !== RFP_STATUS.UNDER_EVALUATION) return false;
  const pending = input.pendingEval;
  if (!pending?.isFinalApprover) return false;

  if (pending.id && pending.approvalStatus) {
    return canCancelRfpViaProposalEvalAccess({
      tabType: input.tabType,
      rfpStatus: input.rfpStatus,
      pending: {
        id: pending.id,
        roleId: pending.roleId,
        userId: pending.userId ?? null,
        delegateUserId: pending.delegateUserId ?? null,
        departmentId: pending.departmentId,
        approvalStatus: pending.approvalStatus,
        isReportingManager: pending.isReportingManager ?? false,
        isFinalApprover: pending.isFinalApprover,
      },
      actor: input.actor,
      requestorManagers: input.requestorManagers,
      delegationEnabled: input.delegationEnabled,
      delegationCtx: input.delegationCtx,
      adminDelegatorBuckets:
        input.adminDelegatorBuckets ?? input.actor.adminDelegatorBuckets,
    });
  }

  return (
    input.actor.isAdmin ||
    isEvalApproverOnProposal(pending, input.actor, input.requestorManagers)
  );
}

/** Shared by detail `canCancelRfp` and POST /rfp/:id/cancel. */
export function canCancelRfp(input: {
  tabType: RfpDetailTabType;
  rfpStatus: string;
  createdBy: string | null;
  actor: ActorBucket;
  requestorManagers?: RequestorManagerIds | null;
  pendingEval?: CancelPendingEval | null;
  evalCtxByApprovalId?: Map<string, DelegationContext>;
  delegationEnabled?: boolean;
  adminDelegatorBuckets?: AdminDelegatorBucket[];
}): boolean {
  if (input.rfpStatus === RFP_STATUS.CANCELLED) return false;
  const delegationCtx =
    input.pendingEval?.id != null
      ? (input.evalCtxByApprovalId?.get(input.pendingEval.id) ?? null)
      : null;
  return (
    canCancelRfpForRequestor(input) ||
    canCancelRfpForFinalApprover({
      tabType: input.tabType,
      rfpStatus: input.rfpStatus,
      actor: input.actor,
      requestorManagers: input.requestorManagers,
      pendingEval: input.pendingEval,
      delegationEnabled:
        input.delegationEnabled ?? (delegationCtx != null),
      delegationCtx,
      adminDelegatorBuckets: input.adminDelegatorBuckets,
    })
  );
}
