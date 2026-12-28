import type { PrismaService } from '@clm/client-database';
import { TenantNotificationService } from '@clm/notification-tenant';
import { PROPOSAL_STATUS } from '../proposal-evaluation/proposal-evaluation.constants.js';
import { formatDisplayDate } from '../workflow-notifications/build-notification-context.js';
import { resolveProfileEmail } from '../workflow-notifications/resolve-recipient-emails.js';
import {
  RFP_SUBMISSION_NOTIFICATION_TEMPLATE_CODE,
  VENDOR_NOTIFICATION_TEMPLATE_CODE,
} from '../workflow-notifications/template-codes.js';
import { emitWelcomeNotification } from '../welcome-notifications/emit-welcome-notification.js';
import { IDLE_PROPOSAL_STATUSES } from './rfp-deadline.js';
import { RFP_DETAIL_TAB_NAMES } from './detail/constants/tab-types.js';
import { RFP_STATUS, RFP_VENDOR_INVITATION_STATUS } from './rfp-status.js';
import { dateOnlyIso } from './rfp-deadline.js';

type MailRecipient = { email: string; name: string; key: string };

type MailDeps = {
  db: PrismaService;
  tenantNotifications: TenantNotificationService;
};

const IDLE = new Set<string>(IDLE_PROPOSAL_STATUSES);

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

async function loadNonSubmitterRecipients(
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

/** After deadline with ≥1 submitted proposal — notify requestor + non-submitting vendors. */
export async function emitProposalSubmissionClosedMails(
  deps: MailDeps,
  input: { rfpId: string },
): Promise<number> {
  const rfp = await deps.db.rfpSubmissions.findFirst({
    where: { id: input.rfpId, isActive: true },
    select: {
      id: true,
      rfpName: true,
      rfpNumber: true,
      rfpStatus: true,
      submissionDeadline: true,
      createdBy: true,
      requesterEmail: true,
      userProfiles_rfpSubmissions_createdByTouserProfiles: {
        select: { firstName: true, lastName: true },
      },
    },
  });
  if (!rfp?.submissionDeadline) return 0;
  if (rfp.rfpStatus !== RFP_STATUS.UNDER_EVALUATION) return 0;

  const [proposalStatuses, invitedCount] = await Promise.all([
    deps.db.proposalSubmissions.findMany({
      where: { rfpSubmissionId: rfp.id, isActive: true },
      select: { status: true },
    }),
    deps.db.rfpVendorInvitations.count({
      where: { rfpSubmissionId: rfp.id, isActive: true },
    }),
  ]);

  const proposalsReceived = proposalStatuses.filter(
    (row) => row.status != null && !IDLE.has(row.status),
  ).length;
  if (proposalsReceived === 0) return 0;

  const rfpName = rfp.rfpName ?? rfp.rfpNumber ?? 'RFP';
  const deadlineIso = dateOnlyIso(rfp.submissionDeadline);
  let sent = 0;

  const fromForm = rfp.requesterEmail?.trim();
  const requestorEmail =
    fromForm && fromForm.includes('@')
      ? fromForm
      : await resolveProfileEmail(deps.db, rfp.createdBy);
  if (requestorEmail) {
    const profile = rfp.userProfiles_rfpSubmissions_createdByTouserProfiles;
    const userName = profile
      ? `${profile.firstName ?? ''} ${profile.lastName ?? ''}`.trim() ||
        'Requestor'
      : 'Requestor';
    const result = await emitWelcomeNotification(deps, {
      templateCode: RFP_SUBMISSION_NOTIFICATION_TEMPLATE_CODE.CLOSED,
      recipientEmails: [requestorEmail],
      context: {
        user_name: userName,
        rfp_name: rfpName,
        proposals_received: String(proposalsReceived),
        invited_vendors: String(invitedCount),
        submission_deadline: formatDisplayDate(rfp.submissionDeadline),
        action_link: rfpRequestorLink(rfp.id),
      },
      idempotencyKey: `proposal-submission-closed:${rfp.id}:${deadlineIso}:requestor`,
    });
    if (result.emitted) sent += 1;
  }

  const vendors = await loadNonSubmitterRecipients(deps.db, rfp.id);
  for (const recipient of vendors) {
    const result = await emitWelcomeNotification(deps, {
      templateCode: VENDOR_NOTIFICATION_TEMPLATE_CODE.SUBMISSION_CLOSED,
      recipientEmails: [recipient.email],
      context: {
        recipient_name: recipient.name,
        rfp_name: rfpName,
        submission_deadline: formatDisplayDate(rfp.submissionDeadline),
        action_link: proposalsLink(),
      },
      idempotencyKey: `vendor-submission-closed:${rfp.id}:${deadlineIso}:${recipient.key}`,
    });
    if (result.emitted) sent += 1;
  }

  return sent;
}
