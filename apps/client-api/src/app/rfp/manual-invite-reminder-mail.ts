import { Logger } from '@nestjs/common';
import type { PrismaService } from '@clm/client-database';
import { TenantNotificationService } from '@clm/notification-tenant';
import { resolveProfileEmail } from '../workflow-notifications/resolve-recipient-emails.js';
import { emitWelcomeNotification } from '../welcome-notifications/emit-welcome-notification.js';
import { RFP_DETAIL_TAB_NAMES } from './detail/constants/tab-types.js';
import {
  formatManualInviteReminderDates,
  manualInviteReminderTemplateCode,
  resolveManualInviteReminderKind,
  type ManualInviteReminderKind,
} from './manual-invite-reminder.js';
import { dateOnlyIso, toUtcDateOnly } from './rfp-deadline.js';
import { RFP_VENDOR_INVITATION_STATUS } from './rfp-status.js';

type MailDeps = {
  db: PrismaService;
  tenantNotifications: TenantNotificationService;
};

const logger = new Logger('RfpManualInviteReminderMail');

function appBaseUrl(): string {
  return (
    process.env.CLIENT_WEB_ORIGIN?.replace(/\/$/, '') ||
    process.env.CLM_APP_BASE_URL?.replace(/\/$/, '') ||
    process.env.VITE_APP_URL?.replace(/\/$/, '') ||
    'http://localhost:4200'
  );
}

function rfpRequestorLink(rfpId: string): string {
  const id = encodeURIComponent(rfpId.trim());
  return `${appBaseUrl()}/rfp-management/${id}?tabType=${RFP_DETAIL_TAB_NAMES.MY_REQUEST}`;
}

export async function notifyManualInviteReminder(
  deps: MailDeps,
  input: { rfpId: string; today?: Date },
): Promise<{ kind: ManualInviteReminderKind; emitted: boolean }> {
  try {
    const today = toUtcDateOnly(input.today ?? new Date());
    const rfp = await deps.db.rfpSubmissions.findFirst({
      where: { id: input.rfpId, isActive: true },
      select: {
        id: true,
        rfpName: true,
        rfpNumber: true,
        rfpStatus: true,
        createdBy: true,
        requesterEmail: true,
        submissionStartDate: true,
        submissionDeadline: true,
        updatedAt: true,
        userProfiles_rfpSubmissions_createdByTouserProfiles: {
          select: { firstName: true, lastName: true },
        },
      },
    });
    if (!rfp) return { kind: null, emitted: false };

    const openInviteCount = await deps.db.rfpVendorInvitations.count({
      where: {
        rfpSubmissionId: rfp.id,
        isActive: true,
        status: RFP_VENDOR_INVITATION_STATUS.OPEN,
      },
    });

    const kind = resolveManualInviteReminderKind({
      rfpStatus: rfp.rfpStatus,
      submissionStartDate: rfp.submissionStartDate,
      submissionDeadline: rfp.submissionDeadline,
      hasOpenInvitations: openInviteCount > 0,
      today,
    });
    if (!kind) return { kind: null, emitted: false };

    const fromForm = rfp.requesterEmail?.trim();
    const email =
      fromForm && fromForm.includes('@')
        ? fromForm
        : await resolveProfileEmail(deps.db, rfp.createdBy);
    if (!email) return { kind, emitted: false };

    const profile = rfp.userProfiles_rfpSubmissions_createdByTouserProfiles;
    const userName = profile
      ? `${profile.firstName ?? ''} ${profile.lastName ?? ''}`.trim() ||
        'Requestor'
      : 'Requestor';
    const dates = formatManualInviteReminderDates({
      submissionStartDate: rfp.submissionStartDate,
      submissionDeadline: rfp.submissionDeadline,
      publishedAt: rfp.updatedAt,
    });

    const result = await emitWelcomeNotification(deps, {
      templateCode: manualInviteReminderTemplateCode(kind),
      recipientEmails: [email],
      context: {
        user_name: userName,
        rfp_name: rfp.rfpName?.trim() || rfp.rfpNumber?.trim() || 'RFP',
        rfp_number: rfp.rfpNumber?.trim() || '',
        ...dates,
        action_link: rfpRequestorLink(rfp.id),
      },
      idempotencyKey: `rfp-manual-invite-reminder:${rfp.id}:${kind}:${dateOnlyIso(today)}`,
    });
    return { kind, emitted: result.emitted };
  } catch (err) {
    logger.error(
      `notifyManualInviteReminder failed rfpId=${input.rfpId}`,
      err instanceof Error ? err.stack : String(err),
    );
    return { kind: null, emitted: false };
  }
}
