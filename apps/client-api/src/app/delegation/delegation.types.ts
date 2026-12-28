import type { RequestorManagerIds } from '@clm/workflow';

/** One approver slot at a workflow level (role holder or reporting manager). */
export type ApprovalSlot = {
  ownerId: string;
};

export type DelegationContext = {
  delegationEnabled: boolean;
  slotOwnerIds: string[];
  /** Direct delegate per owner — ownerId → delegateUserId */
  delegateByOwner: Map<string, string>;
  /** Slot owners who already acted (subset or parent stamp). */
  actedSlotOwnerIds: Set<string>;
};

export type DelegationAccessResult = {
  inBucket: boolean;
  canAct: boolean;
  slotOwnerId: string | null;
  isDelegateActing: boolean;
};

export type ApprovalForDelegation = {
  id: string;
  submissionId?: string;
  /** When set, subset acted-slot lookup uses rfpSubmissionId (RFP publish). */
  rfpSubmissionId?: string;
  workflowLevelId?: string;
  roleId: string | null;
  departmentId: string | null;
  userId: string | null;
  delegateUserId: string | null;
  approvalStatus: string;
  isReportingManager?: boolean;
  groupApprovalResolution: string | null;
};

export type DelegationAccessInput = {
  approval: ApprovalForDelegation;
  actor: {
    profileId: string;
    roleIds: string[];
    departmentIds: string[];
    hasDelegateUserRole: boolean;
    isAdmin?: boolean;
  };
  requestorManagers: RequestorManagerIds | null | undefined;
  delegationEnabled: boolean;
  ctx: DelegationContext | null;
  groupPeerEsignInProgress?: boolean;
};

export type ActionStamp = {
  userId: string;
  delegateUserId: string | null;
};
