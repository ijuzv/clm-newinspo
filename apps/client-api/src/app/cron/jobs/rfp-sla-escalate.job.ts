import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import { RFP_STATUS, SUBMISSION_APPROVAL_STATUS } from '@clm/workflow';
import { NotificationOutboxStatus } from '@clm/notification-core';
import { TenantNotificationService } from '@clm/notification-tenant';
import { ScheduledJobsService } from '../../scheduled-jobs/scheduled-jobs.service.js';
import {
  buildWorkflowNotificationContext,
  formatDisplayDate,
} from '../../workflow-notifications/build-notification-context.js';
import { emitWelcomeNotification } from '../../welcome-notifications/emit-welcome-notification.js';
import { RFP_WORKFLOW_NOTIFICATION_TEMPLATE_CODE } from '../../workflow-notifications/template-codes.js';
import { rfpApproverLink } from '../../rfp/rfp-workflow-mail.js';
import { resolveApproverEmails } from '../../workflow-notifications/resolve-recipient-emails.js';
import {
  groupByPrimaryManager,
  loadDelegateCcEmails,
  loadTenantAdminEmails,
  type EligibleApprover,
} from '../sla-eligible-approvers.js';

export type RfpSlaEscalateJobResult = {
  ok: true;
  message: string;
  scanned: number;
  queued: number;
  markedSent: number;
  skipped: number;
  errors: number;
};

const WAITING_STATUSES = [
  SUBMISSION_APPROVAL_STATUS.PENDING,
  SUBMISSION_APPROVAL_STATUS.ESIGN_INITIATED,
];

@Injectable()
export class RfpSlaEscalateJob {
  private readonly logger = new Logger(RfpSlaEscalateJob.name);

  constructor(
    private readonly db: PrismaService,
    private readonly tenantNotifications: TenantNotificationService,
    private readonly scheduledJobs: ScheduledJobsService,
  ) {}

  async run(): Promise<RfpSlaEscalateJobResult> {
    const now = new Date();
    const candidates = await this.db.submissionApprovals.findMany({
      where: {
        isActive: true,
        isProposalEvaluation: false,
        rfpSubmissionId: { not: null },
        slaEnabled: true,
        slaEsclateToManager: true,
        slaEsclateNotificationSent: false,
        approvalStatus: { in: WAITING_STATUSES },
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

    let queued = 0;
    let markedSent = 0;
    let skipped = 0;
    let errors = 0;
    for (const { id } of candidates) {
      try {
        const outcome = await this.processOne(id);
        if (outcome === 'marked') markedSent += 1;
        else if (outcome === 'queued') queued += 1;
        else skipped += 1;
      } catch (err) {
        errors += 1;
        this.logger.error(
          `RFP SLA escalate failed approvalId=${id}`,
          err instanceof Error ? err.stack : String(err),
        );
      }
    }

    const message = `RFP SLA escalate: scanned=${candidates.length} queued=${queued} markedSent=${markedSent} skipped=${skipped} errors=${errors}`;
    this.logger.log(message);
    return {
      ok: true,
      message,
      scanned: candidates.length,
      queued,
      markedSent,
      skipped,
      errors,
    };
  }

  async processOne(approvalId: string): Promise<'marked' | 'queued' | 'skipped'> {
    const now = new Date();
    const row = await this.db.submissionApprovals.findFirst({
      where: {
        id: approvalId,
        isActive: true,
        isProposalEvaluation: false,
        slaEsclateNotificationSent: false,
        slaEnabled: true,
        slaEsclateToManager: true,
        approvalStatus: { in: WAITING_STATUSES },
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
    const rfp = row?.rfpSubmissions;
    if (
      !row?.rfpSubmissionId ||
      !row.slaExceedsAt ||
      row.slaExceedsAt > now ||
      !row.workflowLevelId ||
      !rfp?.isActive ||
      rfp.rfpStatus !== RFP_STATUS.PENDING_APPROVAL
    ) {
      return 'skipped';
    }

    const requestor = rfp.userProfiles_rfpSubmissions_createdByTouserProfiles;
    const emails = await resolveApproverEmails(
      this.db,
      {
        roleId: row.roleId,
        departmentId: row.departmentId,
        delegateUserId: row.delegateUserId,
        isReportingManager: row.isReportingManager,
        delegationEnabled: row.workflowLevels?.delegationApproval ?? false,
      },
      requestor
        ? {
            primaryManagerId: requestor.primaryManagerId,
            secondaryManagerId: requestor.secondaryManagerId,
          }
        : null,
    );
    const profiles = emails.length
      ? await this.db.userProfile.findMany({
          where: { email: { in: emails }, isActive: true },
          select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
            primaryManagerId: true,
          },
        })
      : [];
    const outstanding: EligibleApprover[] = profiles
      .map((p) => ({
        profileId: p.id,
        email: p.email?.trim() ?? '',
        displayName: `${p.firstName ?? ''} ${p.lastName ?? ''}`.trim() || p.email || p.id,
        primaryManagerId: p.primaryManagerId,
      }))
      .filter((p) => p.email.includes('@'));

    const keys = await this.queueMails({
      approvalId: row.id,
      rfpId: row.rfpSubmissionId,
      rfpName: rfp.rfpName,
      rfpNumber: rfp.rfpNumber,
      requestorName: requestor
        ? `${requestor.firstName ?? ''} ${requestor.lastName ?? ''}`.trim()
        : null,
      submittedDate: rfp.createdAt ?? now,
      slaExceedsAt: row.slaExceedsAt,
      outstanding,
    });

    if (!keys.length) {
      if (outstanding.length > 0) return 'skipped';
      await this.markSent(row.id, row.rfpSubmissionId, row.workflowLevelId);
      return 'marked';
    }
    if (!(await this.allOutboxesPublished(keys))) return 'queued';
    await this.markSent(row.id, row.rfpSubmissionId, row.workflowLevelId);
    return 'marked';
  }

  private async queueMails(input: {
    approvalId: string;
    rfpId: string;
    rfpName: string | null;
    rfpNumber: string | null;
    requestorName: string | null;
    submittedDate: Date;
    slaExceedsAt: Date;
    outstanding: EligibleApprover[];
  }): Promise<string[]> {
    const deps = { db: this.db, tenantNotifications: this.tenantNotifications };
    const grouped = groupByPrimaryManager(input.outstanding);
    const iso = input.slaExceedsAt.toISOString();
    const keys: string[] = [];

    for (const [managerId, approvers] of grouped) {
      const names = approvers.map((a) => a.displayName).join(', ');
      const context = buildWorkflowNotificationContext({
        formId: input.rfpId,
        formSubmissionsCode: input.rfpNumber,
        formTitle: input.rfpName,
        requestorName: input.requestorName,
        approverName: names,
        rejectionReason: null,
        submittedDate: input.submittedDate,
      });
      context.rfp_name = input.rfpName ?? '';
      context.rfp_number = input.rfpNumber ?? '';
      context.action_link = rfpApproverLink(input.rfpId);
      context.redirect_link = context.action_link;
      context.expiration_date = formatDisplayDate(input.slaExceedsAt);

      if (managerId == null) {
        const admins = await loadTenantAdminEmails(this.db);
        if (!admins.length) continue;
        const key = `rfp-sla-escalate:${input.approvalId}:tenant-admin:${iso}`;
        const sent = await emitWelcomeNotification(deps, {
          templateCode: RFP_WORKFLOW_NOTIFICATION_TEMPLATE_CODE.ESCALATED,
          recipientEmails: admins.map((a) => a.email),
          ccEmails: await loadDelegateCcEmails(
            this.db,
            admins.map((a) => a.profileId),
          ),
          context,
          idempotencyKey: key,
        });
        if (sent.emitted) keys.push(key);
        continue;
      }

      const manager = await this.db.userProfile.findFirst({
        where: { id: managerId, isActive: true },
        select: { email: true },
      });
      const managerEmail = manager?.email?.trim();
      if (!managerEmail?.includes('@')) continue;
      const key = `rfp-sla-escalate:${input.approvalId}:${managerId}:${iso}`;
      const sent = await emitWelcomeNotification(deps, {
        templateCode: RFP_WORKFLOW_NOTIFICATION_TEMPLATE_CODE.ESCALATED,
        recipientEmails: [managerEmail],
        ccEmails: await loadDelegateCcEmails(this.db, [managerId]),
        context,
        idempotencyKey: key,
      });
      if (sent.emitted) keys.push(key);
    }
    return keys;
  }

  private async allOutboxesPublished(keys: string[]): Promise<boolean> {
    const rows = await this.db.notificationOutbox.findMany({
      where: { idempotencyKey: { in: keys } },
      select: { status: true },
    });
    if (rows.length < keys.length) return false;
    return rows.every((r) => r.status === NotificationOutboxStatus.PUBLISHED);
  }

  private async markSent(
    approvalId: string,
    rfpSubmissionId: string,
    workflowLevelId: string,
  ): Promise<void> {
    const now = new Date();
    await this.db.$transaction(async (tx) => {
      await tx.submissionApprovals.updateMany({
        where: { id: approvalId, slaEsclateNotificationSent: false },
        data: { slaEsclateNotificationSent: true, updatedAt: now },
      });
      await tx.submissionApprovalsSubset.updateMany({
        where: {
          rfpSubmissionId,
          workflowLevelId,
          isActive: true,
          approvalStatus: { in: WAITING_STATUSES },
          slaEsclateNotificationSent: false,
        },
        data: { slaEsclateNotificationSent: true, updatedAt: now },
      });
    });
    await this.scheduledJobs.cancelRfpSla(approvalId);
  }
}
