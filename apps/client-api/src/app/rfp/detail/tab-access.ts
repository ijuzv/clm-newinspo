import { ForbiddenException } from '@nestjs/common';
import type { RequestorManagerIds } from '@clm/workflow';
import {
  actorApprovedAnyLevel,
  findPendingApprovalForActor,
  type ActorBucket,
  type ApprovalRowForAccess,
} from '../../form-detail/tab-access/tab-access.js';
export type { ApprovalRowForAccess };
import { RFP_STATUS } from '../rfp-status.js';
import {
  RFP_DETAIL_TAB_TYPES,
  type RfpDetailTabType,
} from './constants/tab-types.js';

/** Throws 403 when RFP tab ownership rules fail (admin bypasses). */
export function assertRfpTabRecordAccess(input: {
  tabType: RfpDetailTabType;
  actor: ActorBucket;
  createdBy: string | null;
  submissionDepartmentId: string | null;
  rfpStatus: string;
  approvals: ApprovalRowForAccess[];
  requestorManagers?: RequestorManagerIds | null;
  /** Everyone/majority: APPROVED vote in submissionApprovalsSubset. */
  actorHasSubsetApproval?: boolean;
  pendingApprovalInBucket?: boolean;
  /** Delegate-for-admin when admin is out of bucket (narrow APPROVE_LIST bypass). */
  delegateAdminTabBypass?: boolean;
}): void {
  const { tabType, actor } = input;
  if (actor.isAdmin) return;

  switch (tabType) {
    case RFP_DETAIL_TAB_TYPES.MY_REQUEST:
      if (input.createdBy !== actor.profileId) {
        throw new ForbiddenException('Not your request');
      }
      return;

    case RFP_DETAIL_TAB_TYPES.APPROVE_LIST: {
      const publishPending = input.rfpStatus === RFP_STATUS.PENDING_APPROVAL;
      const evalPending = input.rfpStatus === RFP_STATUS.UNDER_EVALUATION;
      if (!publishPending && !evalPending) {
        throw new ForbiddenException('RFP is not pending approval');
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

    case RFP_DETAIL_TAB_TYPES.TEAM_REQUEST: {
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

    case RFP_DETAIL_TAB_TYPES.APPROVED_LIST:
      if (
        !actorApprovedAnyLevel(input.approvals, actor) &&
        !input.actorHasSubsetApproval
      ) {
        throw new ForbiddenException('You have not approved this RFP');
      }
      return;

    default:
      throw new ForbiddenException('Invalid tab type');
  }
}
