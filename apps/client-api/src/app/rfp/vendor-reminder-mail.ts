import type { PrismaService } from '@clm/client-database';
import { TenantNotificationService } from '@clm/notification-tenant';
import { PROPOSAL_STATUS } from '../proposal-evaluation/proposal-evaluation.constants.js';
import { formatDisplayDate } from '../workflow-notifications/build-notification-context.js';
import { VENDOR_NOTIFICATION_TEMPLATE_CODE } from '../workflow-notifications/template-codes.js';
import { emitWelcomeNotification } from '../welcome-notifications/emit-welcome-notification.js';
import { dateOnlyIso } from './rfp-deadline.js';
import { RFP_VENDOR_INVITATION_STATUS } from './rfp-status.js';

type MailRecipient = { email: string; name: string; key: string };

type MailDeps = {
  db: PrismaService;
  tenantNotifications: TenantNotificationService;
};

function appBaseUrl(): string {
  return (
    process.env.CLIENT_WEB_ORIGIN?.replace(/\/$/, '') ||
    process.env.CLM_APP_BASE_URL?.replace(/\/$/, '') ||
    process.env.VITE_APP_URL?.replace(/\/$/, '') ||
    'http://localhost:4200'
  );
}

function proposalsLink(): string {
  return `${appBaseUrl()}/proposals`;
}

function displayName(
  firstName: string | null | undefined,
  lastName: string | null | undefined,
  fallback: string,
): string {
  return `${firstName ?? ''} ${lastName ?? ''}`.trim() || fallback;
}

async function recipientFromOrg(
  db: PrismaService,
  vendorId: string,
  org: {
    organisationName: string;
    email: string | null;
    linkedUserProfileId: string | null;
  },
): Promise<MailRecipient | null> {
  const profile = org.linkedUserProfileId
    ? await db.userProfile.findUnique({
        where: { id: org.linkedUserProfileId },
        select: { firstName: true, lastName: true, email: true },
      })
    : null;
  const email = profile?.email?.trim() || org.email?.trim() || '';
  if (!email) return null;
  return {
    email,
    name: displayName(profile?.firstName, profile?.lastName, org.organisationName),
    key: vendorId,
  };
}

/** Invited/viewed vendors with open or draft proposals (not yet submitted). */
async function loadReminderRecipients(
  db: PrismaService,
  rfpSubmissionId: string,
): Promise<MailRecipient[]> {
  const proposals = await db.proposalSubmissions.findMany({
    where: {
      rfpSubmissionId,
      isActive: true,
      status: { in: [PROPOSAL_STATUS.OPEN, PROPOSAL_STATUS.DRAFT] },
    },
    select: {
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

  const invitedVendorIds = new Set(
    (
      await db.rfpVendorInvitations.findMany({
        where: {
          rfpSubmissionId,
          isActive: true,
          status: {
            in: [
              RFP_VENDOR_INVITATION_STATUS.INVITED,
              RFP_VENDOR_INVITATION_STATUS.VIEWED,
            ],
          },
        },
        select: { vendorId: true },
      })
    ).map((row) => row.vendorId),
  );

  const recipients: MailRecipient[] = [];
  for (const proposal of proposals) {
    if (!proposal.vendorId || !proposal.organisations) continue;
    if (!invitedVendorIds.has(proposal.vendorId)) continue;
    const row = await recipientFromOrg(
      db,
      proposal.vendorId,
      proposal.organisations,
    );
    if (row) recipients.push(row);
  }
  return recipients;
}

export async function emitVendorReminderMails(
  deps: MailDeps,
  input: { rfpId: string },
): Promise<number> {
  const rfp = await deps.db.rfpSubmissions.findFirst({
    where: { id: input.rfpId, isActive: true },
    select: { id: true, rfpName: true, rfpNumber: true, submissionDeadline: true },
  });
  if (!rfp?.submissionDeadline) return 0;

  const rfpName = rfp.rfpName ?? rfp.rfpNumber ?? 'RFP';
  const recipients = await loadReminderRecipients(deps.db, rfp.id);
  const deadlineIso = dateOnlyIso(rfp.submissionDeadline);
  let sent = 0;

  for (const recipient of recipients) {
    const result = await emitWelcomeNotification(deps, {
      templateCode: VENDOR_NOTIFICATION_TEMPLATE_CODE.REMINDER,
      recipientEmails: [recipient.email],
      context: {
        recipient_name: recipient.name,
        rfp_name: rfpName,
        submission_deadline: formatDisplayDate(rfp.submissionDeadline),
        action_link: proposalsLink(),
      },
      idempotencyKey: `vendor-reminder:${rfp.id}:${deadlineIso}:${recipient.key}`,
    });
    if (result.emitted) sent += 1;
  }
  return sent;
}
