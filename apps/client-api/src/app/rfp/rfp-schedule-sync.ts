import { Injectable } from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import { CloseRfpSubmissionsJob } from '../cron/jobs/close-rfp-submissions.job.js';
import { OpenRfpInvitationsJob } from '../cron/jobs/open-rfp-invitations.job.js';
import { VendorReminderJob } from '../cron/jobs/vendor-reminder.job.js';
import { ScheduledJobsService } from '../scheduled-jobs/scheduled-jobs.service.js';
import { toUtcDateOnly, rfpVendorReminderAt } from '../scheduled-jobs/scheduled-jobs.helpers.js';
import { DocumentProcessingQueue } from '../documents/document-processing.queue.js';
import { RFP_STATUS } from './rfp-status.js';

/**
 * After publish/extend: upsert EventBridge one-shots, then run due jobs inline
 * when the fire time is already past (scheduler skips those).
 */
@Injectable()
export class RfpScheduleSync {
  constructor(
    private readonly db: PrismaService,
    private readonly scheduledJobs: ScheduledJobsService,
    private readonly openJob: OpenRfpInvitationsJob,
    private readonly closeJob: CloseRfpSubmissionsJob,
    private readonly vendorReminderJob: VendorReminderJob,
    private readonly documents: DocumentProcessingQueue,
  ) {}

  async afterPublished(rfpId: string): Promise<void> {
    void this.documents.enqueueRfpDocuments(rfpId);
    await this.scheduledJobs.syncRfpSchedules(rfpId);
    await this.openIfDue(rfpId);
    await this.scheduledJobs.syncRfpSchedules(rfpId);
    await this.reminderIfDue(rfpId);
    await this.scheduledJobs.syncRfpSchedules(rfpId);
    await this.closeIfDue(rfpId);
  }

  async afterRejected(rfpId: string): Promise<void> {
    await this.scheduledJobs.cancelRfpSchedules(rfpId);
    await this.scheduledJobs.syncRfpPublishSla(rfpId);
  }

  async afterCancelled(rfpId: string): Promise<void> {
    await this.scheduledJobs.cancelRfpSchedules(rfpId);
    await this.scheduledJobs.syncRfpPublishSla(rfpId);
  }

  /** Pending publish-approval level — arm RFP SLA timers only. */
  async afterApprovalPending(rfpId: string): Promise<void> {
    await this.scheduledJobs.syncRfpPublishSla(rfpId);
  }

  private async openIfDue(rfpId: string): Promise<void> {
    const today = toUtcDateOnly(new Date());
    const row = await this.db.rfpSubmissions.findFirst({
      where: { id: rfpId, isActive: true },
      select: { rfpStatus: true, submissionStartDate: true },
    });
    const startDate = row?.submissionStartDate
      ? toUtcDateOnly(row.submissionStartDate)
      : null;
    if (
      row?.rfpStatus === RFP_STATUS.PUBLISHED &&
      startDate &&
      startDate.getTime() === today.getTime()
    ) {
      await this.openJob.processOne(rfpId);
    }
  }

  private async reminderIfDue(rfpId: string): Promise<void> {
    const today = toUtcDateOnly(new Date());
    const row = await this.db.rfpSubmissions.findFirst({
      where: { id: rfpId, isActive: true },
      select: {
        rfpStatus: true,
        submissionDeadline: true,
        submissionStartDate: true,
      },
    });
    if (!row?.submissionDeadline || row.rfpStatus !== RFP_STATUS.OPEN) return;
    if (toUtcDateOnly(row.submissionDeadline) < today) return;

    const reminderAt = rfpVendorReminderAt(
      row.submissionDeadline,
      row.submissionStartDate,
    );
    if (!reminderAt || reminderAt > today) return;
    await this.vendorReminderJob.processOne(rfpId);
  }

  private async closeIfDue(rfpId: string): Promise<void> {
    const today = toUtcDateOnly(new Date());
    const row = await this.db.rfpSubmissions.findFirst({
      where: { id: rfpId, isActive: true },
      select: { rfpStatus: true, submissionDeadline: true },
    });
    if (!row) return;
    if (
      row.rfpStatus === RFP_STATUS.OPEN &&
      row.submissionDeadline &&
      row.submissionDeadline < today
    ) {
      await this.closeJob.processOne(rfpId);
      return;
    }
    if (row.rfpStatus === RFP_STATUS.CLOSED) {
      await this.closeJob.processOne(rfpId);
    }
  }
}
