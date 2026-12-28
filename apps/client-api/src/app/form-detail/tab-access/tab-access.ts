import { ForbiddenException } from '@nestjs/common';
import {
  FORM_SUBMISSION_STATUS,
  SUBMISSION_APPROVAL_STATUS,
} from '@clm/workflow';
import type { RequestorManagerIds } from '@clm/workflow';
import {
  CONTRACT_DETAIL_TAB_TYPES,
  type ContractDetailTabType,
} from '../constants/tab-types.js';
import type { AdminDelegatorBucket } from '../../delegation/delegation.access.js';

export type ActorBucket = {
  profileId: string;
  isAdmin: boolean;
  roleIds: string[];
  departmentIds: string[];
  hasDelegateUserRole?: boolean;
  adminDelegatorIds?: string[];
  adminDelegatorBuckets?: AdminDelegatorBucket[];
};

export type ApprovalRowForAccess = {
  id: string;
  roleId: string | null;
  userId: string | null;
  /** Instantiation: workflowLevels.delegationApproverId */
  delegateUserId: string | null;
  departmentId: string | null;
  approvalStatus: string;
  /** Snapshot from submissionApprovals.isReportingManager */
  isReportingManager?: boolean;
  esignEnabled: boolean;
  esignInitiatedAt: Date | null;
  esignCompletedAt: Date | null;
};

/** True if actor is requestor's primary or secondary manager (RM levels, on-demand). */
export function actorIsRequestorManager(
  actor: { profileId: string },
  requestorManagers: RequestorManagerIds | null | undefined,
): boolean {
  if (!requestorManagers) return false;
  const { profileId } = actor;
  return (
    (!!requestorManagers.primaryManagerId &&
      requestorManagers.primaryManagerId === profileId) ||
    (!!requestorManagers.secondaryManagerId &&
      requestorManagers.secondaryManagerId === profileId)
  );
}

/** True if this pending approval is in the actor's queue. */
export function isApprovalInActorBucket(
  row: ApprovalRowForAccess,
  actor: ActorBucket,
  requestorManagers?: RequestorManagerIds | null,
): boolean {
  if (row.approvalStatus !== SUBMISSION_APPROVAL_STATUS.PENDING) return false;
  // Actor who already owns the row (e.g. after action stamp)
  if (row.userId && row.userId === actor.profileId) return true;
  if (row.isReportingManager) {
    return actorIsRequestorManager(actor, requestorManagers);
  }
  if (row.roleId && actor.roleIds.includes(row.roleId)) {
    // role_based + reporting_manager: departmentId null → role only.
    // department_based: departmentId is form submission dept at instantiate.
    if (!row.departmentId) return true;
    return actor.departmentIds.includes(row.departmentId);
  }
  return false;
}

export function findPendingApprovalForActor(
  rows: ApprovalRowForAccess[],
  actor: ActorBucket,
  requestorManagers?: RequestorManagerIds | null,
): ApprovalRowForAccess | undefined {
  return rows.find((r) =>
    isApprovalInActorBucket(r, actor, requestorManagers),
  );
}

export function actorApprovedAnyLevel(
  rows: ApprovalRowForAccess[],
  actor: ActorBucket,
): boolean {
  return rows.some(
    (r) =>
      (r.approvalStatus === SUBMISSION_APPROVAL_STATUS.APPROVED ||
        r.approvalStatus === SUBMISSION_APPROVAL_STATUS.ESIGN_INITIATED) &&
      (r.userId === actor.profileId || r.delegateUserId === actor.profileId),
  );
}

/** Throws 403 when tab ownership rules fail (admin bypasses). */
export function assertTabRecordAccess(input: {
  tabType: ContractDetailTabType;
  actor: ActorBucket;
  createdBy: string | null;
  submissionDepartmentId: string | null;
  formStatus: string;
  approvals: ApprovalRowForAccess[];
  requestorManagers?: RequestorManagerIds | null;
  /** Everyone/majority: APPROVED vote in submissionApprovalsSubset. */
  actorHasSubsetApproval?: boolean;
  /** Stuck e-sign on parent or subset row. */
  hasStuckEsign?: boolean;
  /** Actor approved, subset-voted, or initiated stuck e-sign. */
  actorHasEsignInvolvement?: boolean;
  /** When set, used instead of sync findPendingApprovalForActor for MY_APPROVALS. */
  pendingApprovalInBucket?: boolean;
  /** Delegate-for-admin when admin is out of bucket (narrow MY_APPROVALS bypass). */
  delegateAdminTabBypass?: boolean;
}): void {
  const { tabType, actor } = input;
  if (actor.isAdmin) return;

  switch (tabType) {
    case CONTRACT_DETAIL_TAB_TYPES.MY_REQUEST:
      if (input.createdBy !== actor.profileId) {
        throw new ForbiddenException('Not your request');
      }
      return;

    case CONTRACT_DETAIL_TAB_TYPES.MY_APPROVALS: {
      if (input.formStatus !== FORM_SUBMISSION_STATUS.PENDING) {
        throw new ForbiddenException('Form is not pending approval');
      }
      if (input.delegateAdminTabBypass) {
        return;
      }
      if (
        input.pendingApprovalInBucket === false ||
        (input.pendingApprovalInBucket !== true &&
          !findPendingApprovalForActor(
            input.approvals,
            actor,
            input.requestorManagers,
          ))
      ) {
        throw new ForbiddenException('No pending approval in your bucket');
      }
      return;
    }

    case CONTRACT_DETAIL_TAB_TYPES.TEAM_APPROVALS: {
      const deptOk =
        input.submissionDepartmentId != null &&
        actor.departmentIds.includes(input.submissionDepartmentId);
      const teamApproval = input.approvals.some(
        (r) =>
          r.departmentId != null &&
          actor.departmentIds.includes(r.departmentId),
      );
      if (!deptOk && !teamApproval) {
        throw new ForbiddenException('Not a team request for your department');
      }
      return;
    }

    case CONTRACT_DETAIL_TAB_TYPES.MY_APPROVED_LIST:
      if (
        !actorApprovedAnyLevel(input.approvals, actor) &&
        !input.actorHasSubsetApproval
      ) {
        throw new ForbiddenException('You have not approved this form');
      }
      return;

    case CONTRACT_DETAIL_TAB_TYPES.ESIGN_APPROVALS: {
      if (!input.hasStuckEsign) {
        throw new ForbiddenException('Form is not in e-sign initiated status');
      }
      if (!input.actorHasEsignInvolvement) {
        throw new ForbiddenException('You have not approved this form');
      }
      return;
    }

    case CONTRACT_DETAIL_TAB_TYPES.REPOSITORY: {
      const status = input.formStatus.toLowerCase().replace(/_/g, '-');
      if (status !== 'executed' && status !== 'completed') {
        throw new ForbiddenException(
          'Contract is not in the repository catalog',
        );
      }
      return;
    }

    default:
      throw new ForbiddenException('Invalid tab type');
  }
}
