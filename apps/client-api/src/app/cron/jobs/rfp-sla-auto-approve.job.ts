import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import { RFP_STATUS, SUBMISSION_APPROVAL_STATUS } from '@clm/workflow';
import { TenantNotificationService } from '@clm/notification-tenant';
import { SLA_AUTO_APPROVE_COMMENT } from '../../common/constants.js';
import type { PendingApprovalSnapshot } from '../../form-actions/form-action-engine/validators/common.validation.js';
import { completeApprovedRfpLevel } from '../../rfp/actions/segments/rfp-advance.level.js';
import { notifyRfpPublished } from '../../rfp/rfp-published-mail.js';
import { RfpScheduleSync } from '../../rfp/rfp-schedule-sync.js';
import {
  notifyRfpPendingAfterApproval,
  rfpApproverLink,
} from '../../rfp/rfp-workflow-mail.js';
import { ScheduledJobsService } from '../../scheduled-jobs/scheduled-jobs.service.js';
import {
  buildWorkflowNotificationContext,
  formatDisplayDate,
} from '../../workflow-notifications/build-notification-context.js';
import { emitWelcomeNotification } from '../../welcome-notifications/emit-welcome-notification.js';
import { RFP_WORKFLOW_NOTIFICATION_TEMPLATE_CODE } from '../../workflow-notifications/template-codes.js';
import { resolveApproverEmails } from '../../workflow-notifications/resolve-recipient-emails.js';

export type RfpSlaAutoApproveJobResult = {
  ok: true;
  message: string;
  scanned: number;
  autoApproved: number;
  skipped: number;
  errors: number;
};

@Injectable()
export class RfpSlaAutoApproveJob {
  private readonly logger = new Logger(RfpSlaAutoApproveJob.name);

  constructor(
    private readonly db: PrismaService,
    private readonly tenantNotifications: TenantNotificationService,
    private readonly scheduledJobs: ScheduledJobsService,
    private readonly rfpScheduleSync: RfpScheduleSync,
  ) {}

  async run(): Promise<RfpSlaAutoApproveJobResult> {
    const now = new Date();
    const candidates = await this.db.submissionApprovals.findMany({
      where: {
        isActive: true,
        isProposalEvaluation: false,
        rfpSubmissionId: { not: null },
        slaEnabled: true,
        slaAutoApproveEnabled: true,
        esignEnabled: false,
        approvalStatus: SUBMISSION_APPROVAL_STATUS.PENDING,
        isAutoApproved: false,
        slaExceedsAt: { lte: now },
        rfpSubmissions: {
          isActive: true,
          rfpStatus: RFP_STATUS.PENDING_APPROVAL,
        },
      },
      select: { id: true },
      orderBy: { slaExceedsAt: 'asc' },
      take: 100,
    });

    let autoApproved = 0;
    let skipped = 0;
    let errors = 0;
    for (const { id } of candidates) {
      try {
        const did = await this.processOne(id, now);
        if (did) autoApproved += 1;
        else skipped += 1;
      } catch (err) {
        errors += 1;
        this.logger.error(
          `RFP SLA auto-approve failed approvalId=${id}`,
          err instanceof Error ? err.stack : String(err),
        );
      }
    }

    const message = `RFP SLA auto-approve: scanned=${candidates.length} approved=${autoApproved} skipped=${skipped} errors=${errors}`;
    this.logger.log(message);
    return { ok: true, message, scanned: candidates.length, autoApproved, skipped, errors };
  }

  async processOne(approvalId: string, now: Date = new Date()): Promise<boolean> {
    const pre = await this.db.submissionApprovals.findFirst({
      where: {
        id: approvalId,
        isActive: true,
        isProposalEvaluation: false,
        approvalStatus: SUBMISSION_APPROVAL_STATUS.PENDING,
        isAutoApproved: false,
        slaEnabled: true,
        slaAutoApproveEnabled: true,
        esignEnabled: false,
        rfpSubmissionId: { not: null },
      },
      include: {
        workflowLevels: { select: { delegationApproval: true } },
        rfpSubmissions: {
          select: {
            id: true,
            isActive: true,
            rfpStatus: true,
            rfpName: true,
            rfpNumber: true,
            createdAt: true,
            userProfiles_rfpSubmissions_createdByTouserProfiles: {
              select: {
                firstName: true,
                lastName: true,
                primaryManagerId: true,
                secondaryManagerId: true,
              },
            },
          },
        },
      },
    });
    const rfp = pre?.rfpSubmissions;
    if (
      !pre?.rfpSubmissionId ||
      !pre.slaExceedsAt ||
      pre.slaExceedsAt > now ||
      !pre.workflowLevelId ||
      !rfp?.isActive ||
      rfp.rfpStatus !== RFP_STATUS.PENDING_APPROVAL
    ) {
      return false;
    }

    const requestor = rfp.userProfiles_rfpSubmissions_createdByTouserProfiles;
    const approverEmails = await resolveApproverEmails(
      this.db,
      {
        roleId: pre.roleId,
        departmentId: pre.departmentId,
        delegateUserId: pre.delegateUserId,
        isReportingManager: pre.isReportingManager,
        delegationEnabled: pre.workflowLevels?.delegationApproval ?? false,
      },
      requestor
        ? {
            primaryManagerId: requestor.primaryManagerId,
            secondaryManagerId: requestor.secondaryManagerId,
          }
        : null,
    );

    const result = await this.db.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT a.id
        FROM workflow."submissionApprovals" a
        WHERE a.id = ${approvalId}::uuid
          AND a."isActive" = true
          AND a."isProposalEvaluation" = false
          AND a."rfpSubmissionId" IS NOT NULL
          AND a."approvalStatus" = ${SUBMISSION_APPROVAL_STATUS.PENDING}
          AND a."isAutoApproved" = false
          AND a."slaEnabled" = true
          AND a."slaAutoApproveEnabled" = true
          AND a."esignEnabled" = false
          AND a."slaExceedsAt" IS NOT NULL
          AND a."slaExceedsAt" <= ${now}
        FOR UPDATE SKIP LOCKED
      `;
      if (!locked.length) return null;

      const live = await tx.rfpSubmissions.findFirst({
        where: {
          id: pre.rfpSubmissionId!,
          isActive: true,
          rfpStatus: RFP_STATUS.PENDING_APPROVAL,
        },
        select: { id: true },
      });
      if (!live) return null;

      await tx.submissionApprovalsSubset.updateMany({
        where: {
          rfpSubmissionId: pre.rfpSubmissionId,
          workflowLevelId: pre.workflowLevelId,
          isActive: true,
          approvalStatus: SUBMISSION_APPROVAL_STATUS.PENDING,
        },
        data: {
          approvalStatus: SUBMISSION_APPROVAL_STATUS.APPROVED,
          isAutoApproved: true,
          actionAt: now,
          comments: SLA_AUTO_APPROVE_COMMENT,
          updatedAt: now,
        },
      });

      const advance = await completeApprovedRfpLevel(tx, {
        rfpSubmissionId: pre.rfpSubmissionId!,
        approval: toRfpSnapshot(pre),
        actorId: null,
        comments: SLA_AUTO_APPROVE_COMMENT,
      });
      await tx.submissionApprovals.update({
        where: { id: approvalId },
        data: { isAutoApproved: true, updatedAt: now },
      });
      return advance;
    });

    if (!result) return false;

    const rfpId = pre.rfpSubmissionId;
    const requestorName = requestor
      ? `${requestor.firstName ?? ''} ${requestor.lastName ?? ''}`.trim()
      : null;
    try {
      const context = buildWorkflowNotificationContext({
        formId: rfpId,
        formSubmissionsCode: rfp.rfpNumber,
        formTitle: rfp.rfpName,
        requestorName,
        approverName: 'System',
        rejectionReason: null,
        submittedDate: rfp.createdAt ?? now,
      });
      context.rfp_name = rfp.rfpName ?? '';
      context.rfp_number = rfp.rfpNumber ?? '';
      context.action_link = rfpApproverLink(rfpId);
      context.redirect_link = context.action_link;
      context.auto_approval_date = formatDisplayDate(pre.slaExceedsAt);
      context.expiration_date = formatDisplayDate(pre.slaExceedsAt);
      await emitWelcomeNotification(
        { db: this.db, tenantNotifications: this.tenantNotifications },
        {
          templateCode: RFP_WORKFLOW_NOTIFICATION_TEMPLATE_CODE.AUTO_APPROVED,
          recipientEmails: approverEmails,
          context,
          idempotencyKey: `rfp-sla-auto-approve:${approvalId}:${pre.slaExceedsAt.toISOString()}`,
        },
      );
      const mailDeps = { db: this.db, tenantNotifications: this.tenantNotifications };
      if (result.formStatus === RFP_STATUS.PUBLISHED) {
        await this.rfpScheduleSync.afterPublished(rfpId);
        await notifyRfpPublished(mailDeps, { rfpId });
      } else {
        await notifyRfpPendingAfterApproval(mailDeps, {
          rfpId,
          actedApprovalId: approvalId,
          formStatus: result.formStatus,
          levelCompleted: result.levelCompleted,
        });
      }
    } catch (err) {
      this.logger.error(
        `RFP SLA auto-approve notify failed rfpId=${rfpId} approvalId=${approvalId}`,
        err instanceof Error ? err.stack : String(err),
      );
    }

    await this.scheduledJobs.cancelRfpSla(approvalId);
    await this.scheduledJobs.syncRfpPublishSla(rfpId);
    return true;
  }
}

function toRfpSnapshot(row: {
  id: string;
  rfpSubmissionId: string | null;
  workflowLevelId: string;
  roleId: string | null;
  userId: string | null;
  delegateUserId: string | null;
  departmentId: string | null;
  approvalStatus: string;
  isReportingManager: boolean;
  esignEnabled: boolean;
  esignInitiatedAt: Date | null;
  esignCompletedAt: Date | null;
  comments: string | null;
  approveCommentsRequired: boolean;
  approveQuestionairePopup: boolean;
  approveQuestionnaireFormTemplateId: string | null;
  rejectCommentsRequired: boolean;
  rejectQuestionnairePopup: boolean;
  rejectQuestionnaireFormTemplateId: string | null;
  referbackCommentsRequired: boolean;
  groupApprovalResolution: string | null;
  isFinalApprover: boolean;
  witnessEsignEnabled: boolean;
  witnessName: string | null;
  witnessEmail: string | null;
  levelOrder: number;
}): PendingApprovalSnapshot {
  return {
    id: row.id,
    submissionId: row.rfpSubmissionId ?? row.id,
    workflowLevelId: row.workflowLevelId,
    roleId: row.roleId,
    userId: row.userId,
    delegateUserId: row.delegateUserId,
    departmentId: row.departmentId,
    approvalStatus: row.approvalStatus,
    isReportingManager: row.isReportingManager,
    esignEnabled: row.esignEnabled,
    esignInitiatedAt: row.esignInitiatedAt,
    esignCompletedAt: row.esignCompletedAt,
    comments: row.comments,
    approveCommentsRequired: row.approveCommentsRequired,
    approveQuestionairePopup: row.approveQuestionairePopup,
    approveQuestionnaireFormTemplateId: row.approveQuestionnaireFormTemplateId,
    rejectCommentsRequired: row.rejectCommentsRequired,
    rejectQuestionnairePopup: row.rejectQuestionnairePopup,
    rejectQuestionnaireFormTemplateId: row.rejectQuestionnaireFormTemplateId,
    referbackCommentsRequired: row.referbackCommentsRequired,
    groupApprovalResolution: row.groupApprovalResolution,
    isFinalApprover: row.isFinalApprover,
    witnessEsignEnabled: row.witnessEsignEnabled,
    witnessName: row.witnessName,
    witnessEmail: row.witnessEmail,
    levelOrder: row.levelOrder,
  };
}
