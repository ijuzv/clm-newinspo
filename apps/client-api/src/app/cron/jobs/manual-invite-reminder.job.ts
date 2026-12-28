import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import { TenantNotificationService } from '@clm/notification-tenant';
import { notifyManualInviteReminder } from '../../rfp/manual-invite-reminder-mail.js';
import { toUtcDateOnly } from '../../rfp/rfp-deadline.js';
import {
  RFP_STATUS,
  RFP_VENDOR_INVITATION_STATUS,
} from '../../rfp/rfp-status.js';

export type ManualInviteReminderJobResult = {
  ok: true;
  message: string;
  candidates: number;
  remindersSent: number;
  deadlinePassedSent: number;
};

@Injectable()
export class ManualInviteReminderJob {
  private readonly logger = new Logger(ManualInviteReminderJob.name);

  constructor(
    private readonly db: PrismaService,
    private readonly tenantNotifications: TenantNotificationService,
  ) {}

  async run(): Promise<ManualInviteReminderJobResult> {
    const today = toUtcDateOnly(new Date());
    const candidates = await this.db.rfpSubmissions.findMany({
      where: {
        isActive: true,
        rfpStatus: RFP_STATUS.PUBLISHED,
        submissionStartDate: { lt: today },
        rfpVendorInvitations: {
          some: {
            isActive: true,
            status: RFP_VENDOR_INVITATION_STATUS.OPEN,
          },
        },
      },
      select: { id: true },
    });

    let remindersSent = 0;
    let deadlinePassedSent = 0;
    for (const { id } of candidates) {
      const result = await notifyManualInviteReminder(
        { db: this.db, tenantNotifications: this.tenantNotifications },
        { rfpId: id, today },
      );
      if (!result.emitted) continue;
      if (result.kind === 'deadline_passed') deadlinePassedSent += 1;
      else if (result.kind === 'reminder') remindersSent += 1;
    }

    const message =
      `Manual invite reminders: ${remindersSent} open-window, ` +
      `${deadlinePassedSent} deadline-passed, of ${candidates.length} candidate(s).`;
    this.logger.log(message);
    return {
      ok: true,
      message,
      candidates: candidates.length,
      remindersSent,
      deadlinePassedSent,
    };
  }
}
