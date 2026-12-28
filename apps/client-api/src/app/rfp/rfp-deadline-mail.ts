import type { PrismaService } from '@clm/client-database';
import { TenantNotificationService } from '@clm/notification-tenant';
import { formatDisplayDate } from '../workflow-notifications/build-notification-context.js';
import { VENDOR_NOTIFICATION_TEMPLATE_CODE } from '../workflow-notifications/template-codes.js';
import { emitWelcomeNotification } from '../welcome-notifications/emit-welcome-notification.js';
import {
  RFP_STATUS,
  RFP_VENDOR_INVITATION_STATUS,
} from './rfp-status.js';
import { dateOnlyIso } from './rfp-deadline.js';

export type DeadlineMailKind = 'no_proposals' | 'deadline_extended';

type MailRecipient = { email: string; name: string; key: string };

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

async function loadInvitedViewedRecipients(
  db: PrismaService,
  rfpSubmissionId: string,
): Promise<MailRecipient[]> {
  const invitations = await db.rfpVendorInvitations.findMany({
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

  const recipients: MailRecipient[] = [];
  for (const invitation of invitations) {
    const row = await recipientFromOrg(
      db,
      invitation.vendorId,
      invitation.organisations,
    );
    if (row) recipients.push(row);
  }
  return recipients;
}

async function loadOpenProposalRecipients(
  db: PrismaService,
  rfpSubmissionId: string,
): Promise<MailRecipient[]> {
  const proposals = await db.proposalSubmissions.findMany({
    where: {
      rfpSubmissionId,
      isActive: true,
      status: 'open',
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

  const recipients: MailRecipient[] = [];
  for (const proposal of proposals) {
    if (!proposal.vendorId || !proposal.organisations) continue;
    const row = await recipientFromOrg(
      db,
      proposal.vendorId,
      proposal.organisations,
    );
    if (row) recipients.push(row);
  }
  return recipients;
}

async function loadRequestorRecipient(
  db: PrismaService,
  rfp: {
    createdBy: string | null;
    requesterEmail: string | null;
    requesterName: string | null;
  },
): Promise<MailRecipient | null> {
  if (rfp.createdBy) {
    const profile = await db.userProfile.findFirst({
      where: { id: rfp.createdBy, isActive: true },
      select: { firstName: true, lastName: true, email: true },
    });
    const email = profile?.email?.trim();
    if (email) {
      return {
        email,
        name: displayName(
          profile?.firstName,
          profile?.lastName,
          rfp.requesterName?.trim() || email,
        ),
        key: 'requestor',
      };
    }
  }
  const fallback = rfp.requesterEmail?.trim();
  if (!fallback) return null;
  return {
    email: fallback,
    name: rfp.requesterName?.trim() || fallback,
    key: 'requestor',
  };
}

function buildContext(input: {
  recipientName: string;
  rfpName: string;
  deadline: Date;
  previousDeadline?: Date;
}): Record<string, unknown> {
  return {
    recipient_name: input.recipientName,
    rfp_name: input.rfpName,
    submission_deadline: formatDisplayDate(input.deadline),
    previous_deadline: input.previousDeadline
      ? formatDisplayDate(input.previousDeadline)
      : '',
  };
}

export async function emitRfpDeadlineMails(
  deps: { db: PrismaService; tenantNotifications: TenantNotificationService },
  input: {
    kind: DeadlineMailKind;
    rfpId: string;
    previousDeadline?: Date;
  },
): Promise<number> {
  const rfp = await deps.db.rfpSubmissions.findFirst({
    where: { id: input.rfpId, isActive: true },
    select: {
      id: true,
      rfpName: true,
      rfpNumber: true,
      submissionDeadline: true,
      createdBy: true,
      requesterEmail: true,
      requesterName: true,
      rfpStatus: true,
    },
  });
  if (!rfp?.submissionDeadline) return 0;
  if (
    input.kind === 'no_proposals' &&
    rfp.rfpStatus !== RFP_STATUS.NO_PROPOSALS_RECEIVED
  ) {
    return 0;
  }

  const rfpName = rfp.rfpName ?? rfp.rfpNumber ?? 'RFP';
  const requestor = await loadRequestorRecipient(deps.db, rfp);
  let vendors =
    input.kind === 'deadline_extended'
      ? await loadOpenProposalRecipients(deps.db, rfp.id)
      : await loadInvitedViewedRecipients(deps.db, rfp.id);
  if (input.kind === 'deadline_extended' && vendors.length === 0) {
    vendors = await loadInvitedViewedRecipients(deps.db, rfp.id);
  }
  const seen = new Set<string>();
  const recipients: MailRecipient[] = [];
  for (const row of requestor ? [requestor, ...vendors] : vendors) {
    const key = row.email.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    recipients.push(row);
  }

  const templateCode =
    input.kind === 'no_proposals'
      ? VENDOR_NOTIFICATION_TEMPLATE_CODE.NO_PROPOSALS
      : VENDOR_NOTIFICATION_TEMPLATE_CODE.DEADLINE_EXTENDED;
  const prefix =
    input.kind === 'no_proposals'
      ? 'rfp-no-proposals'
      : 'rfp-deadline-extended';
  const deadlineIso = dateOnlyIso(rfp.submissionDeadline);

  let sent = 0;
  for (const recipient of recipients) {
    const result = await emitWelcomeNotification(deps, {
      templateCode,
      recipientEmails: [recipient.email],
      context: buildContext({
        recipientName: recipient.name,
        rfpName,
        deadline: rfp.submissionDeadline,
        previousDeadline: input.previousDeadline,
      }),
      idempotencyKey: `${prefix}:${rfp.id}:${deadlineIso}:${recipient.key}`,
    });
    if (result.emitted) sent += 1;
  }
  return sent;
}
