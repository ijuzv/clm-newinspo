import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import { TenantNotificationService } from '@clm/notification-tenant';
import {
  RFP_START_SOURCE,
  RFP_STATUS,
  RFP_VENDOR_INVITATION_STATUS,
  type RfpStartSource,
} from '../../rfp/rfp-status.js';
import { VENDOR_NOTIFICATION_TEMPLATE_CODE } from '../../workflow-notifications/template-codes.js';
import { buildVendorInviteNotificationContext } from '../../welcome-notifications/build-vendor-invite-notification-context.js';
import { emitWelcomeNotification } from '../../welcome-notifications/emit-welcome-notification.js';
import { ScheduledJobsService } from '../../scheduled-jobs/scheduled-jobs.service.js';
import { toUtcDateOnly, rfpVendorReminderAt } from '../../scheduled-jobs/scheduled-jobs.helpers.js';
import { VendorReminderJob } from './vendor-reminder.job.js';
import { ensureOpenProposalSubmission } from '../../proposals/ensure-open-proposal.js';

export type OpenRfpInvitationsJobResult = {
  ok: true;
  message: string;
  rfpsOpened: number;
  invitationsMovedToInvited: number;
  inviteEmailsSent: number;
};

@Injectable()
export class OpenRfpInvitationsJob {
  private readonly logger = new Logger(OpenRfpInvitationsJob.name);

  constructor(
    private readonly db: PrismaService,
    private readonly tenantNotifications: TenantNotificationService,
    private readonly scheduledJobs: ScheduledJobsService,
    private readonly vendorReminder: VendorReminderJob,
  ) {}

  async run(options?: {
    startDateOnOrBefore?: boolean;
  }): Promise<OpenRfpInvitationsJobResult> {
    const today = toUtcDateOnly(new Date());
    const candidates = await this.db.rfpSubmissions.findMany({
      where: {
        isActive: true,
        rfpStatus: RFP_STATUS.PUBLISHED,
        submissionStartDate: options?.startDateOnOrBefore
          ? { lte: today }
          : today,
      },
      select: { id: true },
    });

    let rfpsOpened = 0;
    let invitationsMovedToInvited = 0;
    let inviteEmailsSent = 0;

    for (const { id } of candidates) {
      const result = await this.processOne(id, {
        startDateOnOrBefore: options?.startDateOnOrBefore,
      });
      rfpsOpened += result.opened;
      invitationsMovedToInvited += result.invitationsMovedToInvited;
      inviteEmailsSent += result.inviteEmailsSent;
    }

    const message = `Opened ${rfpsOpened} RFP(s), moved ${invitationsMovedToInvited} invitation(s) to invited, sent ${inviteEmailsSent} email(s).`;
    this.logger.log(message);
    return {
      ok: true,
      message,
      rfpsOpened,
      invitationsMovedToInvited,
      inviteEmailsSent,
    };
  }

  async processOne(
    rfpId: string,
    options?: {
      ignoreStartDate?: boolean;
      /** Cron API only: open when start date is today or earlier. */
      startDateOnOrBefore?: boolean;
      /** Defaults to system (cron). Manual invite API passes manual. */
      vendorInvitationSent?: RfpStartSource;
    },
  ): Promise<{
    opened: number;
    invitationsMovedToInvited: number;
    inviteEmailsSent: number;
  }> {
    const today = toUtcDateOnly(new Date());
    const now = new Date();
    const whereSubmissionStartDate = options?.ignoreStartDate
      ? undefined
      : options?.startDateOnOrBefore
        ? { lte: today }
        : today;
    const invitationSource =
      options?.vendorInvitationSent ?? RFP_START_SOURCE.SYSTEM;
    const rfp = await this.db.rfpSubmissions.findFirst({
      where: {
        id: rfpId,
        isActive: true,
        rfpStatus: RFP_STATUS.PUBLISHED,
        submissionStartDate: whereSubmissionStartDate,
      },
      select: {
        id: true,
        rfpName: true,
        rfpNumber: true,
        submissionDeadline: true,
        submissionStartDate: true,
        createdBy: true,
      },
    });
    if (!rfp) {
      return { opened: 0, invitationsMovedToInvited: 0, inviteEmailsSent: 0 };
    }

    const updatedRfp = await this.db.rfpSubmissions.updateMany({
      where: {
        id: rfp.id,
        isActive: true,
        rfpStatus: RFP_STATUS.PUBLISHED,
      },
      data: {
        rfpStatus: RFP_STATUS.OPEN,
        updatedAt: now,
      },
    });
    const opened = updatedRfp.count;

    let invitationsMovedToInvited = 0;
    let inviteEmailsSent = 0;

    const openInvitations = await this.db.rfpVendorInvitations.findMany({
      where: {
        rfpSubmissionId: rfp.id,
        isActive: true,
        status: RFP_VENDOR_INVITATION_STATUS.OPEN,
      },
      select: {
        id: true,
        vendorId: true,
        organisations: {
          select: {
            organisationName: true,
            email: true,
            linkedUserProfileId: true,
          },
        },
      },
    });

    for (const invitation of openInvitations) {
      const profile = invitation.organisations.linkedUserProfileId
        ? await this.db.userProfile.findUnique({
            where: { id: invitation.organisations.linkedUserProfileId },
            select: {
              firstName: true,
              lastName: true,
              email: true,
            },
          })
        : null;
      const recipientEmail =
        profile?.email?.trim() || invitation.organisations.email?.trim() || '';
      if (recipientEmail && rfp.submissionDeadline) {
        const recipientName =
          `${profile?.firstName ?? ''} ${profile?.lastName ?? ''}`.trim() ||
          invitation.organisations.organisationName;
        const result = await emitWelcomeNotification(
          { db: this.db, tenantNotifications: this.tenantNotifications },
          {
            templateCode: VENDOR_NOTIFICATION_TEMPLATE_CODE.INVITE,
            recipientEmails: [recipientEmail],
            context: buildVendorInviteNotificationContext({
              recipientName,
              email: recipientEmail,
              rfpName: rfp.rfpName ?? rfp.rfpNumber ?? 'RFP',
              organisationName: invitation.organisations.organisationName,
              submissionDeadline: rfp.submissionDeadline,
            }),
            idempotencyKey: `rfp-invite:${rfp.id}:${invitation.vendorId}`,
          },
        );
        if (result.emitted) inviteEmailsSent += 1;
      }

      const updatedInvitation = await this.db.rfpVendorInvitations.updateMany({
        where: {
          id: invitation.id,
          status: RFP_VENDOR_INVITATION_STATUS.OPEN,
          isActive: true,
        },
        data: {
          status: RFP_VENDOR_INVITATION_STATUS.INVITED,
          invitationAt: now,
          updatedAt: now,
        },
      });
      invitationsMovedToInvited += updatedInvitation.count;
      await ensureOpenProposalSubmission(this.db, {
        rfpSubmissionId: rfp.id,
        vendorId: invitation.vendorId,
        actorId: rfp.createdBy ?? null,
      });
    }

    // Set-once: first successful open wins (manual API passes source before/with open).
    if (opened > 0 || invitationsMovedToInvited > 0) {
      await this.db.rfpSubmissions.updateMany({
        where: {
          id: rfp.id,
          isActive: true,
          vendorInvitationSent: null,
        },
        data: { vendorInvitationSent: invitationSource },
      });
    }

    await this.scheduledJobs.cancelRfpOpen(rfpId);
    if (opened > 0) {
      await this.scheduledJobs.syncRfpSchedules(rfpId);
      const reminderAt = rfpVendorReminderAt(
        rfp.submissionDeadline,
        rfp.submissionStartDate,
      );
      if (reminderAt && toUtcDateOnly(reminderAt) <= today) {
        await this.vendorReminder.processOne(rfpId);
      }
    }
    return { opened, invitationsMovedToInvited, inviteEmailsSent };
  }
}
