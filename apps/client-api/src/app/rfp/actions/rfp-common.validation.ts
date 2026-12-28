import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { SUBMISSION_APPROVAL_STATUS } from '@clm/workflow';
import { isApprovalInActorBucket } from '../../form-detail/tab-access/tab-access.js';
import type { LoadedActionContext } from '../../form-actions/form-action-engine/validators/common.validation.js';
import { RFP_STATUS } from '../rfp-status.js';

export function assertRfpCommonActionAccess(ctx: LoadedActionContext): void {
  const { form, approval, actor, delegationEnabled, delegationAccess } = ctx;

  if (!form.isActive) {
    throw new NotFoundException('RFP submission not found');
  }
  if (form.status !== RFP_STATUS.PENDING_APPROVAL) {
    throw new ConflictException(
      `RFP must be pending approval to act (current status: ${form.status})`,
    );
  }
  if (approval.approvalStatus !== SUBMISSION_APPROVAL_STATUS.PENDING) {
    throw new ConflictException(
      `Workflow level is not pending (status: ${approval.approvalStatus})`,
    );
  }

  if (actor.isAdmin) return;

  if (delegationEnabled && ctx.delegationCtx) {
    if (!delegationAccess.canAct) {
      const msg =
        delegationAccess.isDelegateActing && !actor.hasDelegateUserRole
          ? 'Invalid permission'
          : 'You do not have access to act on this workflow level';
      throw new ForbiddenException(msg);
    }
    return;
  }

  if (!isApprovalInActorBucket(approval, actor, ctx.requestorManagers)) {
    throw new ForbiddenException(
      'You do not have access to act on this workflow level',
    );
  }
}
