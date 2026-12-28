import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import { TenantNotificationService } from '@clm/notification-tenant';
import { RFP_STATUS } from '../../rfp/rfp-status.js';
import { emitVendorReminderMails } from '../../rfp/vendor-reminder-mail.js';
import { ScheduledJobsService } from '../../scheduled-jobs/scheduled-jobs.service.js';
import {
  toUtcDateOnly,
  rfpVendorReminderAt,
} from '../../scheduled-jobs/scheduled-jobs.helpers.js';

export type VendorReminderJobResult = {
  ok: true;
  message: string;
  rfpsReminded: number;
  emailsSent: number;
};

@Injectable()
export class VendorReminderJob {
  private readonly logger = new Logger(VendorReminderJob.name);

  constructor(
    private readonly db: PrismaService,
    private readonly tenantNotifications: TenantNotificationService,
    private readonly scheduledJobs: ScheduledJobsService,
  ) {}

  async run(): Promise<VendorReminderJobResult> {
    const today = toUtcDateOnly(new Date());
    const candidates = await this.db.rfpSubmissions.findMany({
      where: {
        isActive: true,
        rfpStatus: RFP_STATUS.OPEN,
        submissionDeadline: { gte: today },
      },
      select: { id: true },
    });

    let rfpsReminded = 0;
    let emailsSent = 0;
    for (const { id } of candidates) {
      const result = await this.processOne(id);
      rfpsReminded += result.reminded;
      emailsSent += result.emailsSent;
    }

    const message = `Sent ${emailsSent} vendor reminder email(s) for ${rfpsReminded} RFP(s).`;
    this.logger.log(message);
    return { ok: true, message, rfpsReminded, emailsSent };
  }

  async processOne(rfpId: string): Promise<{
    reminded: number;
    emailsSent: number;
  }> {
    const today = toUtcDateOnly(new Date());
    const rfp = await this.db.rfpSubmissions.findFirst({
      where: {
        id: rfpId,
        isActive: true,
        rfpStatus: RFP_STATUS.OPEN,
      },
      select: {
        id: true,
        submissionDeadline: true,
        submissionStartDate: true,
      },
    });
    if (!rfp?.submissionDeadline) {
      return { reminded: 0, emailsSent: 0 };
    }
    if (toUtcDateOnly(rfp.submissionDeadline) < today) {
      return { reminded: 0, emailsSent: 0 };
    }
    const reminderAt = rfpVendorReminderAt(
      rfp.submissionDeadline,
      rfp.submissionStartDate,
    );
    if (!reminderAt || toUtcDateOnly(reminderAt) > today) {
      return { reminded: 0, emailsSent: 0 };
    }

    const emailsSent = await emitVendorReminderMails(
      { db: this.db, tenantNotifications: this.tenantNotifications },
      { rfpId },
    );
    if (emailsSent > 0) {
      await this.scheduledJobs.cancelRfpVendorReminder(rfpId);
    }
    return { reminded: emailsSent > 0 ? 1 : 0, emailsSent };
  }
}
