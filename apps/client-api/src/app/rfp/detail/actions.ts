import {
  FORM_SUBMISSION_STATUS,
  SUBMISSION_APPROVAL_STATUS,
  type RequestorManagerIds,
} from '@clm/workflow';
import {
  buildDetailActions,
  type PendingApprovalOptions,
} from '../../form-detail/mappers/actions.builder.js';
import type { ActorBucket } from '../../form-detail/tab-access/tab-access.js';
import type { DelegationContext } from '../../delegation/delegation.types.js';
import {
  buildProposalEvalAccess,
  buildProposalEvalActionFlags,
  isActorInProposalEvalApproverBucket,
  type PendingEvalForAccess,
} from '../../proposal-evaluation/proposal-eval-access.js';
import {
  type EvalApprovalForView,
} from '../rfp-clarifications.js';
import { PROPOSAL_STATUS } from '../../proposal-evaluation/proposal-evaluation.constants.js';
import { isExtendableRfpStatus } from '../rfp-deadline.js';
import { RFP_STATUS } from '../rfp-status.js';
import {
  canCancelRfp as resolveCanCancelRfp,
} from '../cancel/can-cancel-rfp.js';
import {
  RFP_DETAIL_TAB_TYPES,
  toContractTabTypeForActions,
  type RfpDetailTabType,
} from './constants/tab-types.js';
import type { RfpDetailActionsDto } from './dto/get-rfp-form-detail.response.dto.js';

function disabledActions(
  patch?: Partial<RfpDetailActionsDto>,
): RfpDetailActionsDto {
  return {
    isApprover: false,
    isRejection: false,
    isReferBack: false,
    isCompleteStep: false,
    isEdit: false,
    isFinalApprover: false,
    isApproveComments: false,
    isApproveQuestionnaire: false,
    approveQuestionnaireId: null,
    isRejectComments: false,
    isRejectQuestionnaire: false,
    rejectQuestionnaireId: null,
    isReferBackComments: false,
    canExtendDeadline: false,
    canRespondClarification: false,
    canEvaluate: false,
    canCompleteEvaluation: false,
    canSkipEvaluation: false,
    canSelectProposal: false,
    canAwardProposal: false,
    canCancelRfp: false,
    canEscalate: false,
    canViewEvaluationComparison: false,
    hasContractSubmission: false,
    ...patch,
  };
}

function isRequestorEdit(
  tabType: RfpDetailTabType,
  rfpStatus: string,
  createdBy: string | null,
  actor: ActorBucket,
): boolean {
  return (
    tabType === RFP_DETAIL_TAB_TYPES.MY_REQUEST &&
    (rfpStatus === RFP_STATUS.REFER_BACK || rfpStatus === RFP_STATUS.DRAFT) &&
    createdBy === actor.profileId
  );
}

function isRequestorExtend(
  tabType: RfpDetailTabType,
  rfpStatus: string,
  createdBy: string | null,
  actor: ActorBucket,
): boolean {
  return (
    tabType === RFP_DETAIL_TAB_TYPES.MY_REQUEST &&
    isExtendableRfpStatus(rfpStatus) &&
    !!createdBy &&
    createdBy === actor.profileId
  );
}

/** Contract action builder keys off pending / referback. */
export function toContractFormStatusForActions(rfpStatus: string): string {
  if (rfpStatus === RFP_STATUS.PENDING_APPROVAL) {
    return FORM_SUBMISSION_STATUS.PENDING;
  }
  if (rfpStatus === RFP_STATUS.REFER_BACK) {
    return FORM_SUBMISSION_STATUS.REFERBACK;
  }
  return rfpStatus;
}

function canRespondVendorClarification(
  rfpStatus: string,
  createdBy: string | null,
  actor: ActorBucket,
): boolean {
  if (!createdBy || createdBy !== actor.profileId) return false;
  return (
    rfpStatus === RFP_STATUS.OPEN || rfpStatus === RFP_STATUS.PUBLISHED
  );
}

export type PendingEvalForProposalFlags = EvalApprovalForView & {
  id?: string;
  approvalStatus: string;
  levelOrder: number;
  isFinalApprover: boolean;
  delegateUserId?: string | null;
  isProposalEvaluation?: boolean;
};

function toPendingEvalForAccess(
  pending: PendingEvalForProposalFlags | null | undefined,
): PendingEvalForAccess | null {
  if (!pending) return null;
  return {
    id: pending.id ?? 'eval-pending',
    roleId: pending.roleId,
    userId: pending.userId ?? null,
    delegateUserId: pending.delegateUserId ?? null,
    departmentId: pending.departmentId,
    approvalStatus: pending.approvalStatus,
    isReportingManager: pending.isReportingManager ?? false,
    isFinalApprover: pending.isFinalApprover,
  };
}

function buildEvalAccessInput(input: {
  tabType: RfpDetailTabType;
  rfpStatus: string;
  actor: ActorBucket;
  requestorManagers?: RequestorManagerIds | null;
  pendingEval?: PendingEvalForProposalFlags | null;
  evalCtxByApprovalId?: Map<string, DelegationContext>;
  hasUnderReviewProposal?: boolean;
  proposalStatus?: string | null;
  isVendor?: boolean;
}) {
  const pending = toPendingEvalForAccess(input.pendingEval);
  const pendingId = pending?.id;
  const delegationCtx =
    pendingId != null
      ? (input.evalCtxByApprovalId?.get(pendingId) ?? null)
      : null;
  return {
    tabType: input.tabType,
    rfpStatus: input.rfpStatus,
    pending,
    actor: input.actor,
    requestorManagers: input.requestorManagers,
    delegationEnabled: delegationCtx != null,
    delegationCtx,
    adminDelegatorBuckets: input.actor.adminDelegatorBuckets,
    hasUnderReviewProposal: input.hasUnderReviewProposal,
    proposalStatus: input.proposalStatus,
    isVendor: input.isVendor,
  };
}

export function applyProposalSelectGate(
  proposalStatus: string | null | undefined,
  canSelectProposal: boolean,
): boolean {
  if (proposalStatus !== PROPOSAL_STATUS.UNDER_REVIEW) return false;
  return canSelectProposal;
}

/** Final in-bucket My Approvals actor (own_role | delegate_approver; not admin). */
export function canViewEvaluationComparison(input: {
  tabType: RfpDetailTabType;
  rfpStatus: string;
  actor: ActorBucket;
  requestorManagers?: RequestorManagerIds | null;
  pendingEval: PendingEvalForProposalFlags | null | undefined;
  evalCtxByApprovalId?: Map<string, DelegationContext>;
}): boolean {
  if (input.tabType !== RFP_DETAIL_TAB_TYPES.APPROVE_LIST) return false;
  if (input.rfpStatus !== RFP_STATUS.UNDER_EVALUATION) return false;
  const pending = input.pendingEval;
  if (
    !pending ||
    pending.approvalStatus !== SUBMISSION_APPROVAL_STATUS.PENDING ||
    !pending.isFinalApprover
  ) {
    return false;
  }
  return isActorInProposalEvalApproverBucket(buildEvalAccessInput(input));
}

function canSelectOnFinalEvalInBucket(input: {
  tabType: RfpDetailTabType;
  rfpStatus: string;
  actor: ActorBucket;
  requestorManagers?: RequestorManagerIds | null;
  pendingEval: PendingEvalForProposalFlags | null | undefined;
  evalCtxByApprovalId?: Map<string, DelegationContext>;
}): boolean {
  return canViewEvaluationComparison(input);
}

export function isActorFinalEvalApproverInBucket(input: {
  actor: ActorBucket;
  requestorManagers?: RequestorManagerIds | null;
  pendingEval: PendingEvalForProposalFlags | null | undefined;
  evalCtxByApprovalId?: Map<string, DelegationContext>;
  rfpStatus?: string;
}): boolean {
  if (input.pendingEval?.isFinalApprover !== true) {
    return false;
  }
  return isActorInProposalEvalApproverBucket(
    buildEvalAccessInput({
      tabType: RFP_DETAIL_TAB_TYPES.APPROVE_LIST,
      rfpStatus: input.rfpStatus ?? RFP_STATUS.UNDER_EVALUATION,
      actor: input.actor,
      requestorManagers: input.requestorManagers,
      pendingEval: input.pendingEval,
      evalCtxByApprovalId: input.evalCtxByApprovalId,
    }),
  );
}

function canEscalateFinalAward(input: {
  tabType: RfpDetailTabType;
  rfpStatus: string;
  actor: ActorBucket;
  pendingEval: PendingEvalForProposalFlags | null | undefined;
  requestorManagers?: RequestorManagerIds | null;
  evalCtxByApprovalId?: Map<string, DelegationContext>;
}): boolean {
  return buildProposalEvalActionFlags(buildEvalAccessInput(input)).canEscalate;
}

function canCompleteNonFinalEval(input: {
  tabType: RfpDetailTabType;
  rfpStatus: string;
  actor: ActorBucket;
  requestorManagers?: RequestorManagerIds | null;
  pendingEval: PendingEvalForProposalFlags | null | undefined;
  evalCtxByApprovalId?: Map<string, DelegationContext>;
}): boolean {
  return buildProposalEvalActionFlags(buildEvalAccessInput(input))
    .canCompleteEvaluation;
}

function canSkipNonFinalEval(input: {
  tabType: RfpDetailTabType;
  rfpStatus: string;
  actor: ActorBucket;
  requestorManagers?: RequestorManagerIds | null;
  pendingEval: PendingEvalForProposalFlags | null | undefined;
  evalCtxByApprovalId?: Map<string, DelegationContext>;
}): boolean {
  return buildProposalEvalActionFlags(buildEvalAccessInput(input))
    .canSkipEvaluation;
}

function canAwardOnRfpDetail(input: {
  tabType: RfpDetailTabType;
  rfpStatus: string;
  actor: ActorBucket;
  requestorManagers?: RequestorManagerIds | null;
  pendingEval: PendingEvalForProposalFlags | null | undefined;
  evalCtxByApprovalId?: Map<string, DelegationContext>;
  isVendor: boolean;
  hasUnderReviewProposal: boolean;
}): boolean {
  if (input.isVendor) return false;
  return buildProposalEvalActionFlags(buildEvalAccessInput(input)).canAwardProposal;
}

export function buildRfpDetailActions(input: {
  tabType: RfpDetailTabType;
  rfpStatus: string;
  isWorkflowApprovalMapped: boolean;
  actor: ActorBucket;
  createdBy: string | null;
  approvals: PendingApprovalOptions[];
  requestorManagers?: RequestorManagerIds | null;
  actorAlreadyVotedOnPendingLevel?: boolean;
  delegationCanActOverride?: boolean;
  ctxByApprovalId?: Map<string, DelegationContext>;
  evalCtxByApprovalId?: Map<string, DelegationContext>;
  isFinalApprover?: boolean;
  pendingEval?: PendingEvalForProposalFlags | null;
  isVendor?: boolean;
  hasUnderReviewProposal?: boolean;
  completeStepAllowed?: boolean;
}): RfpDetailActionsDto {
  const edit = isRequestorEdit(
    input.tabType,
    input.rfpStatus,
    input.createdBy,
    input.actor,
  );
  const extend = isRequestorExtend(
    input.tabType,
    input.rfpStatus,
    input.createdBy,
    input.actor,
  );
  const canRespondClarification = canRespondVendorClarification(
    input.rfpStatus,
    input.createdBy,
    input.actor,
  );
  const isFinalApprover = input.isFinalApprover === true;
  const evalAccessBase = {
    tabType: input.tabType,
    rfpStatus: input.rfpStatus,
    actor: input.actor,
    requestorManagers: input.requestorManagers,
    pendingEval: input.pendingEval,
    evalCtxByApprovalId: input.evalCtxByApprovalId,
    isVendor: input.isVendor,
    hasUnderReviewProposal: input.hasUnderReviewProposal,
  };
  const canCancelRfp = resolveCanCancelRfp({
    tabType: input.tabType,
    rfpStatus: input.rfpStatus,
    createdBy: input.createdBy,
    actor: input.actor,
    requestorManagers: input.requestorManagers,
    pendingEval: input.pendingEval,
    evalCtxByApprovalId: input.evalCtxByApprovalId,
  });
  const canSelectProposal = canSelectOnFinalEvalInBucket(evalAccessBase);
  const canViewComparison = canViewEvaluationComparison(evalAccessBase);
  const canCompleteEvaluation = canCompleteNonFinalEval(evalAccessBase);
  const canSkipEvaluation = canSkipNonFinalEval(evalAccessBase);
  const canEscalate = canEscalateFinalAward(evalAccessBase);
  const canAwardProposal = canAwardOnRfpDetail({
    ...evalAccessBase,
    isVendor: input.isVendor === true,
    hasUnderReviewProposal: input.hasUnderReviewProposal === true,
  });

  if (
    input.tabType === RFP_DETAIL_TAB_TYPES.MY_REQUEST ||
    input.tabType === RFP_DETAIL_TAB_TYPES.TEAM_REQUEST ||
    input.tabType === RFP_DETAIL_TAB_TYPES.APPROVED_LIST
  ) {
    return disabledActions({
      isEdit: edit,
      canExtendDeadline: extend,
      canRespondClarification,
      isFinalApprover,
      canCancelRfp,
      canSelectProposal,
      canAwardProposal,
      canCompleteEvaluation,
      canSkipEvaluation,
      canEscalate,
      canViewEvaluationComparison: canViewComparison,
    });
  }

  if (!input.isWorkflowApprovalMapped) {
    return disabledActions({
      canExtendDeadline: extend,
      canRespondClarification,
      isFinalApprover,
      canCancelRfp,
      canSelectProposal,
      canAwardProposal,
      canCompleteEvaluation,
      canSkipEvaluation,
      canEscalate,
      canViewEvaluationComparison: canViewComparison,
    });
  }

  const contract = buildDetailActions({
    tabType: toContractTabTypeForActions(input.tabType),
    formStatus: toContractFormStatusForActions(input.rfpStatus),
    actor: input.actor,
    approvals: input.approvals,
    requestorManagers: input.requestorManagers,
    actorAlreadyVotedOnPendingLevel: input.actorAlreadyVotedOnPendingLevel,
    delegationCanActOverride: input.delegationCanActOverride,
    ctxByApprovalId: input.ctxByApprovalId,
    completeStepAllowed: input.completeStepAllowed,
  });

  return disabledActions({
    isApprover: contract.isApprover,
    isRejection: contract.isRejection,
    isReferBack: contract.isReferBack,
    isCompleteStep: contract.isCompleteStep,
    isApproveComments: contract.isApproveComments,
    isApproveQuestionnaire: contract.isApproveQuestionnaire,
    approveQuestionnaireId: contract.approveQuestionnaireId,
    isRejectComments: contract.isRejectComments,
    isRejectQuestionnaire: contract.isRejectQuestionnaire,
    rejectQuestionnaireId: contract.rejectQuestionnaireId,
    isReferBackComments: contract.isReferBackComments,
    canExtendDeadline: extend,
    canRespondClarification,
    isFinalApprover,
    canCancelRfp,
    canSelectProposal,
    canAwardProposal,
    canCompleteEvaluation,
    canSkipEvaluation,
    canEscalate,
    canViewEvaluationComparison: canViewComparison,
  });
}

/**
 * Pending evaluation step for a proposal.
 * Shared RFP-level approvals (isProposalEvaluation) apply to every proposal.
 */
export function findLowestPendingEval(
  approvals: PendingEvalForProposalFlags[],
  _proposalId: string,
): PendingEvalForProposalFlags | null {
  const pending = approvals
    .filter(
      (a) =>
        a.approvalStatus === SUBMISSION_APPROVAL_STATUS.PENDING &&
        a.isProposalEvaluation === true,
    )
    .sort((a, b) => a.levelOrder - b.levelOrder);
  return pending[0] ?? null;
}

export function proposalEvalActionFlags(input: {
  actor: ActorBucket;
  requestorManagers?: RequestorManagerIds | null;
  pending: PendingEvalForProposalFlags | null;
  tabType: RfpDetailTabType;
  rfpStatus: string;
  evalCtxByApprovalId?: Map<string, DelegationContext>;
}): {
  canEvaluate: boolean;
  canSelectProposal: boolean;
} {
  const access = buildProposalEvalAccess(
    buildEvalAccessInput({
      tabType: input.tabType,
      rfpStatus: input.rfpStatus,
      actor: input.actor,
      requestorManagers: input.requestorManagers,
      pendingEval: input.pending,
      evalCtxByApprovalId: input.evalCtxByApprovalId,
    }),
  );
  const myApprovals = input.tabType === RFP_DETAIL_TAB_TYPES.APPROVE_LIST;
  const approverLike =
    access.mode === 'own_role' || access.mode === 'delegate_approver';
  if (!myApprovals || !approverLike) {
    return { canEvaluate: false, canSelectProposal: false };
  }
  if (input.pending?.isFinalApprover) {
    return { canEvaluate: false, canSelectProposal: true };
  }
  return { canEvaluate: true, canSelectProposal: false };
}

export function actorIsFinalEvalApprover(input: {
  actor: ActorBucket;
  requestorManagers?: RequestorManagerIds | null;
  approvals: PendingEvalForProposalFlags[];
  proposalIds: string[];
}): boolean {
  return input.proposalIds.some(
    (id) =>
      proposalEvalActionFlags({
        actor: input.actor,
        requestorManagers: input.requestorManagers,
        pending: findLowestPendingEval(input.approvals, id),
        tabType: RFP_DETAIL_TAB_TYPES.APPROVE_LIST,
        rfpStatus: RFP_STATUS.UNDER_EVALUATION,
      }).canSelectProposal,
  );
}
