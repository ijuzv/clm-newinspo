import {
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import {
  SUBMISSION_APPROVAL_STATUS,
  type RequestorManagerIds,
} from '@clm/workflow';
import {
  isAnyAdminInBucketForPending,
  resolveDelegationAccess,
  type AdminDelegatorBucket,
} from '../delegation/delegation.access.js';
import {
  isDirectApproverForRow,
  resolveSlotForAction,
} from '../delegation/delegation.resolver.js';
import { buildActionStamp } from '../delegation/delegation.stamp.js';
import type {
  ActionStamp,
  DelegationAccessResult,
  DelegationContext,
} from '../delegation/delegation.types.js';
import type { ActorBucket } from '../form-detail/tab-access/tab-access.js';
import { RFP_DETAIL_TAB_TYPES } from '../rfp/detail/constants/tab-types.js';
import { RFP_STATUS } from '../rfp/rfp-status.js';
import {
  EVALUATION_WARNING_CODE,
  PROPOSAL_EVALUATION_ACTION,
  type ProposalEvaluationAction,
} from './proposal-evaluation.actions.js';
import {
  isProposalEvaluable,
  isProposalSelectable,
} from './proposal-status.helpers.js';

export type PendingEvalForAccess = {
  id: string;
  roleId: string | null;
  userId: string | null;
  delegateUserId: string | null;
  departmentId: string | null;
  approvalStatus: string;
  isReportingManager: boolean;
  isFinalApprover: boolean;
  submissionId?: string;
  workflowLevelId?: string;
  groupApprovalResolution?: string | null;
};

export type ProposalEvalActorMode =
  | 'own_role'
  | 'delegate_approver'
  | 'delegate_admin'
  | 'admin'
  | 'none';

export type ProposalEvalActionFlags = {
  canCompleteEvaluation: boolean;
  canSkipEvaluation: boolean;
  canRecommend: boolean;
  canDoNotRecommend: boolean;
  canAskClarification: boolean;
  canAwardProposal: boolean;
  canCancelRfpFinal: boolean;
  canEscalate: boolean;
};

export type ProposalEvalAccessResult = ProposalEvalActionFlags & {
  mode: ProposalEvalActorMode;
  personallyInBucket: boolean;
  canActOnLevel: boolean;
  delegationAccess: DelegationAccessResult | null;
  actionStamp: ActionStamp | null;
};

export type BuildProposalEvalAccessInput = {
  tabType?: string;
  rfpStatus: string;
  pending: PendingEvalForAccess | null | undefined;
  actor: ActorBucket;
  requestorManagers?: RequestorManagerIds | null;
  delegationEnabled?: boolean;
  delegationCtx?: DelegationContext | null;
  adminDelegatorBuckets?: AdminDelegatorBucket[];
  proposalStatus?: string | null;
  hasUnderReviewProposal?: boolean;
  isVendor?: boolean;
};

const EMPTY_FLAGS: ProposalEvalActionFlags = {
  canCompleteEvaluation: false,
  canSkipEvaluation: false,
  canRecommend: false,
  canDoNotRecommend: false,
  canAskClarification: false,
  canAwardProposal: false,
  canCancelRfpFinal: false,
  canEscalate: false,
};

/** Personally in bucket — excludes delegate path. */
export function isActorPersonallyInEvalBucket(
  pending: PendingEvalForAccess,
  actor: Pick<ActorBucket, 'profileId' | 'roleIds' | 'departmentIds'>,
  requestorManagers?: RequestorManagerIds | null,
): boolean {
  if (pending.userId && pending.userId === actor.profileId) return true;
  return isDirectApproverForRow(pending, actor, requestorManagers);
}

function isEvalLevelActive(
  pending: PendingEvalForAccess | null | undefined,
): pending is PendingEvalForAccess {
  return (
    !!pending &&
    pending.approvalStatus === SUBMISSION_APPROVAL_STATUS.PENDING
  );
}

function resolveDelegationAccessForEval(
  pending: PendingEvalForAccess,
  actor: ActorBucket,
  requestorManagers: RequestorManagerIds | null | undefined,
  delegationEnabled: boolean,
  ctx: DelegationContext | null | undefined,
): DelegationAccessResult | null {
  if (!delegationEnabled || !ctx) return null;
  return resolveDelegationAccess({
    approval: {
      id: pending.id,
      submissionId: pending.submissionId ?? '',
      workflowLevelId: pending.workflowLevelId ?? '',
      roleId: pending.roleId,
      departmentId: pending.departmentId,
      userId: pending.userId,
      delegateUserId: pending.delegateUserId,
      approvalStatus: pending.approvalStatus,
      isReportingManager: pending.isReportingManager,
      groupApprovalResolution: pending.groupApprovalResolution ?? null,
    },
    actor: {
      profileId: actor.profileId,
      roleIds: actor.roleIds,
      departmentIds: actor.departmentIds,
      hasDelegateUserRole: actor.hasDelegateUserRole ?? false,
    },
    requestorManagers,
    delegationEnabled: true,
    ctx,
  });
}

function isAdminInBucketForPending(input: {
  pending: PendingEvalForAccess;
  adminBuckets: AdminDelegatorBucket[];
  requestorManagers?: RequestorManagerIds | null;
  delegationEnabled: boolean;
  ctx: DelegationContext | null | undefined;
}): boolean {
  return isAnyAdminInBucketForPending({
    approval: {
      id: input.pending.id,
      roleId: input.pending.roleId,
      userId: input.pending.userId,
      delegateUserId: input.pending.delegateUserId,
      departmentId: input.pending.departmentId,
      approvalStatus: input.pending.approvalStatus,
      isReportingManager: input.pending.isReportingManager,
      esignEnabled: false,
      esignInitiatedAt: null,
      esignCompletedAt: null,
      submissionId: input.pending.submissionId,
      workflowLevelId: input.pending.workflowLevelId,
      groupApprovalResolution: input.pending.groupApprovalResolution ?? null,
    },
    adminBuckets: input.adminBuckets,
    requestorManagers: input.requestorManagers,
    delegationEnabled: input.delegationEnabled,
    ctx: input.ctx ?? null,
  });
}

export function resolveProposalEvalActorMode(input: {
  pending: PendingEvalForAccess;
  actor: ActorBucket;
  requestorManagers?: RequestorManagerIds | null;
  delegationEnabled?: boolean;
  delegationCtx?: DelegationContext | null;
  adminDelegatorBuckets?: AdminDelegatorBucket[];
}): {
  mode: ProposalEvalActorMode;
  personallyInBucket: boolean;
  delegationAccess: DelegationAccessResult | null;
} {
  const {
    pending,
    actor,
    requestorManagers,
    delegationEnabled = false,
    delegationCtx,
    adminDelegatorBuckets = [],
  } = input;

  const personallyInBucket = isActorPersonallyInEvalBucket(
    pending,
    actor,
    requestorManagers,
  );
  if (personallyInBucket) {
    return { mode: 'own_role', personallyInBucket: true, delegationAccess: null };
  }

  const delegationAccess = resolveDelegationAccessForEval(
    pending,
    actor,
    requestorManagers,
    delegationEnabled,
    delegationCtx,
  );
  if (delegationAccess?.canAct && delegationAccess.isDelegateActing) {
    return {
      mode: 'delegate_approver',
      personallyInBucket: false,
      delegationAccess,
    };
  }

  if (actor.isAdmin) {
    return { mode: 'admin', personallyInBucket: false, delegationAccess: null };
  }

  const adminBuckets =
    actor.adminDelegatorBuckets?.length
      ? actor.adminDelegatorBuckets
      : adminDelegatorBuckets;
  if (
    actor.hasDelegateUserRole &&
    (actor.adminDelegatorIds?.length || adminBuckets.length) &&
    adminBuckets.length > 0 &&
    !isAdminInBucketForPending({
      pending,
      adminBuckets,
      requestorManagers,
      delegationEnabled,
      ctx: delegationCtx,
    })
  ) {
    return {
      mode: 'delegate_admin',
      personallyInBucket: false,
      delegationAccess: null,
    };
  }

  return { mode: 'none', personallyInBucket: false, delegationAccess: null };
}

function approverActionFlags(input: {
  isFinalApprover: boolean;
  proposalStatus?: string | null;
  hasUnderReviewProposal?: boolean;
}): ProposalEvalActionFlags {
  const { isFinalApprover, proposalStatus, hasUnderReviewProposal } = input;
  const evaluable =
    proposalStatus != null && isProposalEvaluable(proposalStatus);
  const awardEligible =
    isFinalApprover &&
    (proposalStatus != null
      ? isProposalSelectable(proposalStatus)
      : hasUnderReviewProposal === true);
  return {
    canCompleteEvaluation: !isFinalApprover,
    canSkipEvaluation: !isFinalApprover,
    canRecommend: !isFinalApprover && evaluable,
    canDoNotRecommend: !isFinalApprover && evaluable,
    canAskClarification: !isFinalApprover && evaluable,
    canAwardProposal: awardEligible,
    canCancelRfpFinal: isFinalApprover,
    canEscalate: false,
  };
}

function adminActionFlags(isFinalApprover: boolean): ProposalEvalActionFlags {
  return {
    canCompleteEvaluation: false,
    canSkipEvaluation: !isFinalApprover,
    canRecommend: false,
    canDoNotRecommend: false,
    canAskClarification: false,
    canAwardProposal: false,
    canCancelRfpFinal: isFinalApprover,
    canEscalate: isFinalApprover,
  };
}

function flagsForMode(input: {
  mode: ProposalEvalActorMode;
  personallyInBucket: boolean;
  pending: PendingEvalForAccess;
  proposalStatus?: string | null;
  hasUnderReviewProposal?: boolean;
}): ProposalEvalActionFlags {
  const { mode, pending, proposalStatus, hasUnderReviewProposal } = input;
  const isFinal = pending.isFinalApprover;

  switch (mode) {
    case 'own_role':
      if (!input.personallyInBucket) return EMPTY_FLAGS;
      return approverActionFlags({
        isFinalApprover: isFinal,
        proposalStatus,
        hasUnderReviewProposal,
      });
    case 'delegate_approver':
      return approverActionFlags({
        isFinalApprover: isFinal,
        proposalStatus,
        hasUnderReviewProposal,
      });
    case 'admin':
    case 'delegate_admin':
      return adminActionFlags(isFinal);
    default:
      return EMPTY_FLAGS;
  }
}

export function resolveProposalEvalActionStamp(input: {
  mode: ProposalEvalActorMode;
  delegationAccess: DelegationAccessResult | null;
  actor: Pick<ActorBucket, 'profileId'>;
  delegationCtx?: DelegationContext | null;
}): ActionStamp | null {
  const { mode, delegationAccess, actor, delegationCtx } = input;
  if (mode === 'delegate_approver' && delegationAccess?.slotOwnerId) {
    return buildActionStamp({
      slotOwnerId: delegationAccess.slotOwnerId,
      isDelegateActing: true,
      actorId: actor.profileId,
    });
  }
  if (mode === 'own_role') {
    const slot =
      delegationCtx != null
        ? resolveSlotForAction(delegationCtx, actor)
        : null;
    const slotOwnerId = slot?.slotOwnerId ?? actor.profileId;
    return buildActionStamp({
      slotOwnerId,
      isDelegateActing: false,
      actorId: actor.profileId,
    });
  }
  if (mode === 'admin' || mode === 'delegate_admin') {
    return buildActionStamp({
      slotOwnerId: actor.profileId,
      isDelegateActing: mode === 'delegate_admin',
      actorId: actor.profileId,
    });
  }
  return null;
}

/** Shared access for RFP detail flags, proposal detail flags, and action API. */
export function buildProposalEvalAccess(
  input: BuildProposalEvalAccessInput,
): ProposalEvalAccessResult {
  const empty: ProposalEvalAccessResult = {
    mode: 'none',
    personallyInBucket: false,
    canActOnLevel: false,
    delegationAccess: null,
    actionStamp: null,
    ...EMPTY_FLAGS,
  };

  if (input.isVendor) return empty;
  if (
    input.tabType != null &&
    input.tabType !== RFP_DETAIL_TAB_TYPES.APPROVE_LIST
  ) {
    return empty;
  }
  if (input.rfpStatus !== RFP_STATUS.UNDER_EVALUATION) return empty;
  if (!isEvalLevelActive(input.pending)) return empty;

  const pending = input.pending;
  const { mode, personallyInBucket, delegationAccess } =
    resolveProposalEvalActorMode({
      pending,
      actor: input.actor,
      requestorManagers: input.requestorManagers,
      delegationEnabled: input.delegationEnabled,
      delegationCtx: input.delegationCtx,
      adminDelegatorBuckets: input.adminDelegatorBuckets,
    });

  const flags = flagsForMode({
    mode,
    personallyInBucket,
    pending,
    proposalStatus: input.proposalStatus,
    hasUnderReviewProposal: input.hasUnderReviewProposal,
  });

  const canActOnLevel = mode !== 'none';
  const actionStamp = canActOnLevel
    ? resolveProposalEvalActionStamp({
        mode,
        delegationAccess,
        actor: input.actor,
        delegationCtx: input.delegationCtx,
      })
    : null;

  return {
    mode,
    personallyInBucket,
    canActOnLevel,
    delegationAccess,
    actionStamp,
    ...flags,
  };
}

/** UI flag bundle — RFP detail + proposal drawer. */
export function buildProposalEvalActionFlags(
  input: BuildProposalEvalAccessInput,
): ProposalEvalActionFlags {
  const access = buildProposalEvalAccess(input);
  return {
    canCompleteEvaluation: access.canCompleteEvaluation,
    canSkipEvaluation: access.canSkipEvaluation,
    canRecommend: access.canRecommend,
    canDoNotRecommend: access.canDoNotRecommend,
    canAskClarification: access.canAskClarification,
    canAwardProposal: access.canAwardProposal,
    canCancelRfpFinal: access.canCancelRfpFinal,
    canEscalate: access.canEscalate,
  };
}

export function canCancelRfpViaProposalEvalAccess(input: {
  tabType: string;
  rfpStatus: string;
  pending: PendingEvalForAccess | null | undefined;
  actor: ActorBucket;
  requestorManagers?: RequestorManagerIds | null;
  delegationEnabled?: boolean;
  delegationCtx?: DelegationContext | null;
  adminDelegatorBuckets?: AdminDelegatorBucket[];
}): boolean {
  if (input.tabType !== RFP_DETAIL_TAB_TYPES.APPROVE_LIST) return false;
  if (input.rfpStatus !== RFP_STATUS.UNDER_EVALUATION) return false;
  const access = buildProposalEvalAccess({
    tabType: input.tabType,
    rfpStatus: input.rfpStatus,
    pending: input.pending,
    actor: input.actor,
    requestorManagers: input.requestorManagers,
    delegationEnabled: input.delegationEnabled,
    delegationCtx: input.delegationCtx,
    adminDelegatorBuckets: input.adminDelegatorBuckets,
  });
  return access.canCancelRfpFinal;
}

export function canEscalateViaProposalEvalAccess(input: {
  rfpStatus: string;
  pending: PendingEvalForAccess | null | undefined;
  actor: ActorBucket;
  requestorManagers?: RequestorManagerIds | null;
  delegationEnabled?: boolean;
  delegationCtx?: DelegationContext | null;
  adminDelegatorBuckets?: AdminDelegatorBucket[];
}): boolean {
  if (input.rfpStatus !== RFP_STATUS.UNDER_EVALUATION) return false;
  const access = buildProposalEvalAccess({
    tabType: RFP_DETAIL_TAB_TYPES.APPROVE_LIST,
    rfpStatus: input.rfpStatus,
    pending: input.pending,
    actor: input.actor,
    requestorManagers: input.requestorManagers,
    delegationEnabled: input.delegationEnabled,
    delegationCtx: input.delegationCtx,
    adminDelegatorBuckets: input.adminDelegatorBuckets,
  });
  return access.canEscalate;
}

export function isActorInProposalEvalApproverBucket(
  input: BuildProposalEvalAccessInput,
): boolean {
  const access = buildProposalEvalAccess(input);
  return (
    access.mode === 'own_role' ||
    access.mode === 'delegate_approver'
  );
}

export function assertProposalEvalActionAllowed(
  action: ProposalEvaluationAction,
  access: ProposalEvalAccessResult,
): void {
  if (!access.canActOnLevel) {
    throw new ForbiddenException(
      'You do not have access to act on this workflow level',
    );
  }

  const allowedByAction: Record<ProposalEvaluationAction, boolean> = {
    [PROPOSAL_EVALUATION_ACTION.COMPLETE_ALL]: access.canCompleteEvaluation,
    [PROPOSAL_EVALUATION_ACTION.SKIP]: access.canSkipEvaluation,
    [PROPOSAL_EVALUATION_ACTION.RECOMMEND]: access.canRecommend,
    [PROPOSAL_EVALUATION_ACTION.DO_NOT_RECOMMEND]: access.canDoNotRecommend,
    [PROPOSAL_EVALUATION_ACTION.REQUEST_CLARIFICATION]:
      access.canAskClarification,
    [PROPOSAL_EVALUATION_ACTION.AWARD]: access.canAwardProposal,
  };

  if (!allowedByAction[action]) {
    throw new ConflictException({
      success: false,
      code: EVALUATION_WARNING_CODE.ACTION_NOT_ALLOWED,
      message: `${action} action is not allowed for the current workflow step.`,
    });
  }

  if (
    access.mode === 'delegate_approver' &&
    access.delegationAccess?.isDelegateActing &&
    !(access.delegationAccess.canAct)
  ) {
    throw new ForbiddenException('Invalid permission');
  }
}
