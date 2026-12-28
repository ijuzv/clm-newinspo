import { Logger } from '@nestjs/common';
import type { PrismaService } from '@clm/client-database';
import { TenantNotificationService } from '@clm/notification-tenant';
import { formatDisplayDate } from '../workflow-notifications/build-notification-context.js';
import { resolveProfileEmail } from '../workflow-notifications/resolve-recipient-emails.js';
import { RFP_WORKFLOW_NOTIFICATION_TEMPLATE_CODE } from '../workflow-notifications/template-codes.js';
import { emitWelcomeNotification } from '../welcome-notifications/emit-welcome-notification.js';
import { RFP_DETAIL_TAB_NAMES } from './detail/constants/tab-types.js';

type MailDeps = {
  db: PrismaService;
  tenantNotifications: TenantNotificationService;
};

const logger = new Logger('RfpPublishedMail');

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

/** After final approval or bypass submit — notify requestor that RFP is published. */
export async function notifyRfpPublished(
  deps: MailDeps,
  input: { rfpId: string; publishedAt?: Date },
): Promise<void> {
  try {
    const rfp = await deps.db.rfpSubmissions.findFirst({
      where: { id: input.rfpId, isActive: true },
      select: {
        id: true,
        rfpName: true,
        rfpNumber: true,
        createdBy: true,
        requesterEmail: true,
        userProfiles_rfpSubmissions_createdByTouserProfiles: {
          select: { firstName: true, lastName: true },
        },
      },
    });
    if (!rfp) return;

    const fromForm = rfp.requesterEmail?.trim();
    const email =
      fromForm && fromForm.includes('@')
        ? fromForm
        : await resolveProfileEmail(deps.db, rfp.createdBy);
    if (!email) return;

    const profile = rfp.userProfiles_rfpSubmissions_createdByTouserProfiles;
    const userName = profile
      ? `${profile.firstName ?? ''} ${profile.lastName ?? ''}`.trim() ||
        'Requestor'
      : 'Requestor';

    await emitWelcomeNotification(deps, {
      templateCode: RFP_WORKFLOW_NOTIFICATION_TEMPLATE_CODE.PUBLISHED,
      recipientEmails: [email],
      context: {
        user_name: userName,
        rfp_name: rfp.rfpName?.trim() || rfp.rfpNumber?.trim() || 'RFP',
        rfp_number: rfp.rfpNumber?.trim() || '',
        published_date: formatDisplayDate(input.publishedAt ?? new Date()),
        action_link: rfpRequestorLink(rfp.id),
      },
      idempotencyKey: `rfp-published:${rfp.id}`,
    });
  } catch (err) {
    logger.error(
      `notifyRfpPublished failed rfpId=${input.rfpId}`,
      err instanceof Error ? err.stack : String(err),
    );
  }
}
