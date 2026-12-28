import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import { SUBMISSION_APPROVAL_STATUS } from '@clm/workflow';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { TenantNotificationService } from '@clm/notification-tenant';
import { ActorPermissionsService } from '../../common/actor-permissions.service.js';
import { PROFILE_DELEGATION, ROLE_CODES } from '../../common/constants.js';
import { loadAdminDelegatorBuckets } from '../../delegation/delegation.access.js';
import { buildDelegationContext } from '../../delegation/delegation.resolver.js';
import type { ActorBucket } from '../../form-detail/tab-access/tab-access.js';
import { resolveActorProfileId } from '../../user-management/common/actor.js';
import { findPendingSharedEvalApproval } from '../detail/evaluation-summary.js';
import { isRfpDetailTabType } from '../detail/constants/tab-types.js';
import type {
  CancelRfpRequestDto,
  CancelRfpResponseDto,
} from '../dto/cancel-rfp.dto.js';
import { RfpScheduleSync } from '../rfp-schedule-sync.js';
import { RFP_STATUS } from '../rfp-status.js';
import { applyRfpCancel } from './apply-rfp-cancel.js';
import {
  canCancelRfpForFinalApprover,
  canCancelRfpForRequestor,
} from './can-cancel-rfp.js';
import { emitRfpCancelledMails } from './rfp-cancel-mail.js';
import {
  resolveCancelMailSegment,
  resolveCancelWorkflowScope,
} from './rfp-cancel-segment.js';
import {
  RFP_CANCEL_ERROR,
  RFP_CANCEL_TAB,
  RFP_CANCEL_TYPE,
  isRfpCancelType,
} from './rfp-cancel.constants.js';

@Injectable()
export class RfpCancelService {
  constructor(
    private readonly db: PrismaService,
    private readonly actorPermissions: ActorPermissionsService,
    private readonly tenantNotifications: TenantNotificationService,
    private readonly rfpScheduleSync: RfpScheduleSync,
  ) {}

  async cancel(
    rfpId: string,
    dto: CancelRfpRequestDto,
    session: UserSession,
  ): Promise<CancelRfpResponseDto> {
    const comments = dto.comments?.trim() ?? '';
    if (!comments) {
      throw new BadRequestException(RFP_CANCEL_ERROR.COMMENTS_REQUIRED);
    }
    if (!isRfpCancelType(dto.type)) {
      throw new BadRequestException(RFP_CANCEL_ERROR.INVALID_TYPE);
    }
    const tabType = dto.tabType;
    if (!isRfpDetailTabType(tabType)) {
      throw new BadRequestException(RFP_CANCEL_ERROR.INVALID_TAB);
    }
    const expectedTab =
      dto.type === RFP_CANCEL_TYPE.REQUESTOR
        ? RFP_CANCEL_TAB.REQUESTOR
        : RFP_CANCEL_TAB.FINAL_APPROVER;
    if (tabType !== expectedTab) {
      throw new BadRequestException(RFP_CANCEL_ERROR.INVALID_TAB);
    }

    const actor = await this.resolveActor(session);
    const row = await this.db.rfpSubmissions.findFirst({
      where: { id: rfpId, isActive: true },
      select: {
        id: true,
        rfpStatus: true,
        createdBy: true,
        userProfiles_rfpSubmissions_createdByTouserProfiles: {
          select: { primaryManagerId: true, secondaryManagerId: true },
        },
        submissionApprovals: {
          where: { isActive: true },
          select: {
            id: true,
            roleId: true,
            userId: true,
            delegateUserId: true,
            departmentId: true,
            isReportingManager: true,
            approvalStatus: true,
            levelOrder: true,
            isFinalApprover: true,
            isProposalEvaluation: true,
            workflowLevelId: true,
            groupApprovalResolution: true,
            workflowLevels: {
              select: { delegationApproval: true },
            },
          },
        },
      },
    });
    if (!row) {
      throw new NotFoundException('RFP submission not found');
    }
    if (row.rfpStatus === RFP_STATUS.CANCELLED) {
      throw new ConflictException(RFP_CANCEL_ERROR.ALREADY_CANCELLED);
    }

    const createdByProfile =
      row.userProfiles_rfpSubmissions_createdByTouserProfiles;
    const requestorManagers = createdByProfile
      ? {
          primaryManagerId: createdByProfile.primaryManagerId,
          secondaryManagerId: createdByProfile.secondaryManagerId,
        }
      : null;
    const pendingEval = findPendingSharedEvalApproval(
      row.submissionApprovals,
      SUBMISSION_APPROVAL_STATUS.PENDING,
    );
    const pendingForCancel = pendingEval
      ? {
          id: pendingEval.id,
          roleId: pendingEval.roleId,
          userId: pendingEval.userId,
          delegateUserId: pendingEval.delegateUserId,
          departmentId: pendingEval.departmentId,
          isReportingManager: pendingEval.isReportingManager,
          approvalStatus: pendingEval.approvalStatus,
          isFinalApprover: pendingEval.isFinalApprover,
        }
      : null;
    const delegationEnabled =
      pendingEval?.workflowLevels?.delegationApproval === true;
    const delegationCtx =
      pendingEval && delegationEnabled
        ? await buildDelegationContext(this.db, {
            approval: {
              id: pendingEval.id,
              submissionId: row.id,
              workflowLevelId: pendingEval.workflowLevelId,
              roleId: pendingEval.roleId,
              departmentId: pendingEval.departmentId,
              userId: pendingEval.userId,
              delegateUserId: pendingEval.delegateUserId,
              approvalStatus: pendingEval.approvalStatus,
              isReportingManager: pendingEval.isReportingManager,
              groupApprovalResolution: pendingEval.groupApprovalResolution,
            },
            delegationEnabled: true,
            requestorManagers,
          })
        : null;

    const allowed =
      dto.type === RFP_CANCEL_TYPE.REQUESTOR
        ? canCancelRfpForRequestor({
            tabType,
            rfpStatus: row.rfpStatus ?? '',
            createdBy: row.createdBy,
            actor,
          })
        : canCancelRfpForFinalApprover({
            tabType,
            rfpStatus: row.rfpStatus ?? '',
            actor,
            requestorManagers,
            pendingEval: pendingForCancel,
            delegationEnabled,
            delegationCtx,
            adminDelegatorBuckets: actor.adminDelegatorBuckets,
          });
    if (!allowed) {
      throw new ForbiddenException(RFP_CANCEL_ERROR.NOT_ALLOWED);
    }

    const now = new Date();
    const scope = resolveCancelWorkflowScope(row.rfpStatus ?? '');
    const applied = await this.db.$transaction((tx) =>
      applyRfpCancel(tx, {
        rfpId,
        actorId: actor.profileId,
        comments,
        workflowScope: scope,
        now,
      }),
    );
    if (applied.updated < 1) {
      throw new ConflictException(RFP_CANCEL_ERROR.ALREADY_CANCELLED);
    }

    await this.rfpScheduleSync.afterCancelled(rfpId);
    await emitRfpCancelledMails(
      { db: this.db, tenantNotifications: this.tenantNotifications },
      {
        rfpId,
        actorType: dto.type,
        actorProfileId: actor.profileId,
        comments,
        segment: resolveCancelMailSegment(dto.type, row.rfpStatus ?? ''),
        cancelledAt: now,
      },
    );

    return {
      id: rfpId,
      status: RFP_STATUS.CANCELLED,
      message: 'RFP cancelled',
    };
  }

  private async resolveActor(session: UserSession): Promise<ActorBucket> {
    const profileId = await resolveActorProfileId(this.db, session);
    const { isAdmin } =
      await this.actorPermissions.resolveForProfile(profileId);
    const mappings = await this.db.userMapping.findMany({
      where: { userId: profileId, isActive: true },
      select: {
        roleId: true,
        departmentId: true,
        role: { select: { code: true } },
      },
    });
    const hasDelegateUserRole = mappings.some(
      (m) => m.role.code === PROFILE_DELEGATION.roleCode,
    );
    const adminDelegatorBuckets = hasDelegateUserRole
      ? await loadAdminDelegatorBuckets(this.db, profileId)
      : [];
    return {
      profileId,
      isAdmin:
        isAdmin || mappings.some((m) => m.role.code === ROLE_CODES.ADMIN),
      roleIds: [...new Set(mappings.map((m) => m.roleId))],
      departmentIds: [...new Set(mappings.map((m) => m.departmentId))],
      hasDelegateUserRole,
      adminDelegatorIds: adminDelegatorBuckets.map((b) => b.profileId),
      adminDelegatorBuckets,
    };
  }
}
