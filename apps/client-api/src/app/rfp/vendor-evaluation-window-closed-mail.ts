import { Logger } from '@nestjs/common';
import type { PrismaService } from '@clm/client-database';
import { TenantNotificationService } from '@clm/notification-tenant';
import { VENDOR_NOTIFICATION_TEMPLATE_CODE } from '../workflow-notifications/template-codes.js';
import { emitWelcomeNotification } from '../welcome-notifications/emit-welcome-notification.js';
import { RFP_VENDOR_INVITATION_STATUS } from './rfp-status.js';

type MailDeps = {
  db: PrismaService;
  tenantNotifications: TenantNotificationService;
};

const logger = new Logger('VendorEvaluationWindowClosedMail');

function appBaseUrl(): string {
  return (
    process.env.CLIENT_WEB_ORIGIN?.replace(/\/$/, '') ||
    process.env.CLM_APP_BASE_URL?.replace(/\/$/, '') ||
    process.env.VITE_APP_URL?.replace(/\/$/, '') ||
    'http://localhost:4200'
  );
}

/**
 * After requestor early-starts evaluation: expire invitations still invited/viewed,
 * then notify those vendors that they can no longer submit.
 * Does not touch responded/declined invitations or the deadline-cron close path.
 */
export async function emitVendorEvaluationWindowClosedMails(
  deps: MailDeps,
  input: {
    rfpId: string;
    requestorName: string;
  },
): Promise<number> {
  try {
    const rfp = await deps.db.rfpSubmissions.findFirst({
      where: { id: input.rfpId, isActive: true },
      select: { id: true, rfpName: true, rfpNumber: true },
    });
    if (!rfp) return 0;

    const invitations = await deps.db.rfpVendorInvitations.findMany({
      where: {
        rfpSubmissionId: rfp.id,
        isActive: true,
        status: {
          in: [
            RFP_VENDOR_INVITATION_STATUS.INVITED,
            RFP_VENDOR_INVITATION_STATUS.VIEWED,
          ],
        },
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
    if (invitations.length === 0) return 0;

    // Expire first so vendors cannot act even if notify fails.
    const now = new Date();
    await deps.db.rfpVendorInvitations.updateMany({
      where: {
        id: { in: invitations.map((row) => row.id) },
        isActive: true,
        status: {
          in: [
            RFP_VENDOR_INVITATION_STATUS.INVITED,
            RFP_VENDOR_INVITATION_STATUS.VIEWED,
          ],
        },
      },
      data: {
        status: RFP_VENDOR_INVITATION_STATUS.EXPIRED,
        expiredAt: now,
        updatedAt: now,
      },
    });

    let sent = 0;
    const actionLink = `${appBaseUrl()}/proposals`;
    for (const invitation of invitations) {
      const profile = invitation.organisations.linkedUserProfileId
        ? await deps.db.userProfile.findUnique({
            where: { id: invitation.organisations.linkedUserProfileId },
            select: { firstName: true, lastName: true, email: true },
          })
        : null;
      const email =
        profile?.email?.trim() || invitation.organisations.email?.trim() || '';
      if (!email) continue;

      const recipientName =
        `${profile?.firstName ?? ''} ${profile?.lastName ?? ''}`.trim() ||
        invitation.organisations.organisationName;

      const result = await emitWelcomeNotification(deps, {
        templateCode: VENDOR_NOTIFICATION_TEMPLATE_CODE.EVALUATION_WINDOW_CLOSED,
        recipientEmails: [email],
        context: {
          recipient_name: recipientName,
          rfp_name: rfp.rfpName?.trim() || rfp.rfpNumber?.trim() || 'RFP',
          rfp_number: rfp.rfpNumber?.trim() || '',
          requestor_name: input.requestorName,
          action_link: actionLink,
        },
        idempotencyKey: `vendor-eval-window-closed:${rfp.id}:${invitation.vendorId}`,
      });
      if (result.emitted) sent += 1;
    }

    return sent;
  } catch (err) {
    logger.error(
      `emitVendorEvaluationWindowClosedMails failed rfpId=${input.rfpId}`,
      err instanceof Error ? err.stack : String(err),
    );
    return 0;
  }
}
