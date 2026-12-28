import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import {
  FORM_SUBMISSION_STATUS,
  SUBMISSION_APPROVAL_STATUS,
} from '@clm/workflow';
import { NotificationOutboxStatus } from '@clm/notification-core';
import { TenantNotificationService } from '@clm/notification-tenant';
import {
  buildWorkflowNotificationContext,
  formatDisplayDate,
} from '../../workflow-notifications/build-notification-context.js';
import { emitWorkflowNotification } from '../../workflow-notifications/emit-workflow-notification.js';
import {
  SLA_NOTIFICATION_TEMPLATE,
} from '../../workflow-notifications/template-codes.js';
import {
  groupByPrimaryManager,
  loadDelegateCcEmails,
  loadEligibleApprovers,
  loadTenantAdminEmails,
  type EligibleApprover,
} from '../sla-eligible-approvers.js';
import { ScheduledJobsService } from '../../scheduled-jobs/scheduled-jobs.service.js';

export type SlaEscalateJobResult = {
  ok: true;
  message: string;
  scanned: number;
  queued: number;
  markedSent: number;
  skipped: number;
  errors: number;
};

const LIVE_FORM_STATUSES = [
  FORM_SUBMISSION_STATUS.PENDING,
  FORM_SUBMISSION_STATUS.ESIGN_INITIATED,
];

const WAITING_STATUSES = [
  SUBMISSION_APPROVAL_STATUS.PENDING,
  SUBMISSION_APPROVAL_STATUS.ESIGN_INITIATED,
];

@Injectable()
export class SlaEscalateJob {
  private readonly logger = new Logger(SlaEscalateJob.name);

  constructor(
    private readonly db: PrismaService,
    private readonly tenantNotifications: TenantNotificationService,
    private readonly scheduledJobs: ScheduledJobsService,
  ) {}

  async run(): Promise<SlaEscalateJobResult> {
    const now = new Date();
    const candidates = await this.db.submissionApprovals.findMany({
      where: {
        isActive: true,
        slaEnabled: true,
        slaEsclateToManager: true,
        slaEsclateNotificationSent: false,
        approvalStatus: { in: WAITING_STATUSES },
        slaExceedsAt: { lte: now },
        formSubmissions: {
          isActive: true,
          status: { in: LIVE_FORM_STATUSES },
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
          `SLA escalate failed approvalId=${id}`,
          err instanceof Error ? err.stack : String(err),
        );
      }
    }

    const message = `SLA escalate: scanned=${candidates.length} queued=${queued} markedSent=${markedSent} skipped=${skipped} errors=${errors}`;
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

  async processOne(
    approvalId: string,
  ): Promise<'marked' | 'queued' | 'skipped'> {
    const now = new Date();
    const row = await this.db.submissionApprovals.findFirst({
      where: {
        id: approvalId,
        isActive: true,
        slaEsclateNotificationSent: false,
        slaEnabled: true,
        slaEsclateToManager: true,
        approvalStatus: { in: WAITING_STATUSES },
      },
    });
    if (
      !row?.slaExceedsAt ||
      row.slaExceedsAt > now ||
      !row.submissionId ||
      !row.workflowLevelId
    )
      return 'skipped';

    const form = await this.db.formSubmission.findFirst({
      where: {
        id: row.submissionId,
        isActive: true,
        status: { in: LIVE_FORM_STATUSES },
      },
      select: { id: true },
    });
    if (!form) return 'skipped';

    const outstanding = await loadEligibleApprovers(this.db, {
      roleId: row.roleId,
      departmentId: row.departmentId,
      isReportingManager: row.isReportingManager,
      submissionId: row.submissionId,
      workflowLevelId: row.workflowLevelId,
      groupApprovalResolution: row.groupApprovalResolution,
      userId: row.userId,
    });

    const slaExceedsAtIso = row.slaExceedsAt.toISOString();
    const keys = await this.phase1Queue({
      approvalId: row.id,
      formId: row.submissionId,
      slaExceedsAtIso,
      outstanding,
      expirationDate: row.slaExceedsAt,
    });

    if (!keys.length) {
      if (outstanding.length > 0) {
        this.logger.warn(
          `SLA escalate: outstanding approvers but no recipients queued approvalId=${row.id}`,
        );
        return 'skipped';
      }
      // Nothing to notify — mark sent so we don't loop forever.
      await this.markNotificationSent(
        row.id,
        row.submissionId,
        row.workflowLevelId,
      );
      return 'marked';
    }

    const allPublished = await this.allOutboxesPublished(keys);
    if (!allPublished) return 'queued';

    await this.markNotificationSent(
      row.id,
      row.submissionId,
      row.workflowLevelId,
    );
    return 'marked';
  }

  /** Phase 1: emit one escalated mail per manager (or tenant-admin orphan group). */
  private async phase1Queue(input: {
    approvalId: string;
    formId: string;
    slaExceedsAtIso: string;
    outstanding: EligibleApprover[];
    expirationDate: Date;
  }): Promise<string[]> {
    const deps = {
      db: this.db,
      tenantNotifications: this.tenantNotifications,
    };
    const bundle = await this.loadSubmissionBundle(input.formId);
    if (!bundle) return [];

    const grouped = groupByPrimaryManager(input.outstanding);
    const keys: string[] = [];

    for (const [managerId, approvers] of grouped) {
      if (managerId == null) {
        const admins = await loadTenantAdminEmails(this.db);
        if (!admins.length) {
          this.logger.warn(
            `SLA escalate: no tenant admins for orphans approvalId=${input.approvalId}`,
          );
          continue;
        }
        const key = `sla-escalate:${input.approvalId}:tenant-admin:${input.slaExceedsAtIso}`;
        keys.push(key);
        const toEmails = admins.map((a) => a.email);
        const ccEmails = await loadDelegateCcEmails(
          this.db,
          admins.map((a) => a.profileId),
        );
        const context = buildWorkflowNotificationContext({
          formId: bundle.id,
          formSubmissionsCode: bundle.formSubmissionsCode,
          formTitle: bundle.formTitle,
          requestorName: bundle.requestorName,
          approverName: approvers.map((a) => a.displayName).join(', '),
          rejectionReason: null,
          submittedDate: bundle.createdAt,
          vendorName: bundle.vendorName,
        });
        context.expiration_date = formatDisplayDate(input.expirationDate);

        await emitWorkflowNotification(deps, {
          templateCode: SLA_NOTIFICATION_TEMPLATE.ESCALATED.code,
          recipientEmails: toEmails,
          ccEmails,
          context,
          idempotencyKey: key,
        });
        continue;
      }

      const manager = await this.db.userProfile.findFirst({
        where: { id: managerId, isActive: true },
        select: { id: true, email: true },
      });
      const managerEmail = manager?.email?.trim();
      if (!managerEmail?.includes('@')) {
        this.logger.warn(
          `SLA escalate: manager ${managerId} has no email approvalId=${input.approvalId}`,
        );
        continue;
      }

      const key = `sla-escalate:${input.approvalId}:${managerId}:${input.slaExceedsAtIso}`;
      keys.push(key);
      // CC = manager's active always/until delegate (not the outstanding approvers').
      const ccEmails = await loadDelegateCcEmails(this.db, [managerId]);
      if (!ccEmails.length) {
        this.logger.debug(
          `SLA escalate: no active delegate CC for manager=${managerId} approvalId=${input.approvalId}`,
        );
      }
      const context = buildWorkflowNotificationContext({
        formId: bundle.id,
        formSubmissionsCode: bundle.formSubmissionsCode,
        formTitle: bundle.formTitle,
        requestorName: bundle.requestorName,
        approverName: approvers.map((a) => a.displayName).join(', '),
        rejectionReason: null,
        submittedDate: bundle.createdAt,
        vendorName: bundle.vendorName,
      });
      context.expiration_date = formatDisplayDate(input.expirationDate);

      await emitWorkflowNotification(deps, {
        templateCode: SLA_NOTIFICATION_TEMPLATE.ESCALATED.code,
        recipientEmails: [managerEmail],
        ccEmails,
        context,
        idempotencyKey: key,
      });
    }

    return keys;
  }

  private async allOutboxesPublished(keys: string[]): Promise<boolean> {
    if (!keys.length) return true;
    const rows = await this.db.notificationOutbox.findMany({
      where: { idempotencyKey: { in: keys } },
      select: { idempotencyKey: true, status: true },
    });
    if (rows.length < keys.length) return false;
    return rows.every((r) => r.status === NotificationOutboxStatus.PUBLISHED);
  }

  private async markNotificationSent(
    approvalId: string,
    submissionId: string,
    workflowLevelId: string,
  ): Promise<void> {
    const now = new Date();
    await this.db.$transaction(async (tx) => {
      await tx.submissionApprovals.updateMany({
        where: {
          id: approvalId,
          slaEsclateNotificationSent: false,
        },
        data: {
          slaEsclateNotificationSent: true,
          updatedAt: now,
        },
      });
      await tx.submissionApprovalsSubset.updateMany({
        where: {
          submissionId,
          workflowLevelId,
          isActive: true,
          approvalStatus: {
            in: [
              SUBMISSION_APPROVAL_STATUS.PENDING,
              SUBMISSION_APPROVAL_STATUS.ESIGN_INITIATED,
            ],
          },
          slaEsclateNotificationSent: false,
        },
        data: {
          slaEsclateNotificationSent: true,
          updatedAt: now,
        },
      });
    });
    await this.scheduledJobs.cancelSlaForApprovalId(approvalId);
  }

  private async loadSubmissionBundle(formId: string) {
    const row = await this.db.formSubmission.findFirst({
      where: { id: formId, isActive: true },
      select: {
        id: true,
        formSubmissionsCode: true,
        createdAt: true,
        formTemplate: { select: { title: true } },
        vendor: { select: { organisationName: true } },
        createdByProfile: {
          select: { firstName: true, lastName: true },
        },
      },
    });
    if (!row) return null;
    const requestor = row.createdByProfile;
    return {
      id: row.id,
      formSubmissionsCode: row.formSubmissionsCode,
      createdAt: row.createdAt,
      formTitle: row.formTemplate.title,
      vendorName: row.vendor?.organisationName ?? null,
      requestorName: requestor
        ? `${requestor.firstName} ${requestor.lastName}`.trim()
        : null,
    };
  }
}
