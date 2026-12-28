import { Logger } from '@nestjs/common';
import type { PrismaService } from '@clm/client-database';
import { TenantNotificationService } from '@clm/notification-tenant';
import { formatDisplayDate } from '../workflow-notifications/build-notification-context.js';
import { resolveProfileEmail } from '../workflow-notifications/resolve-recipient-emails.js';
import { PROPOSAL_AWARD_NOTIFICATION_TEMPLATE_CODE } from '../workflow-notifications/template-codes.js';
import { emitWelcomeNotification } from '../welcome-notifications/emit-welcome-notification.js';
import { RFP_DETAIL_TAB_NAMES } from '../rfp/detail/constants/tab-types.js';
import { PROPOSAL_STATUS } from './proposal-evaluation.constants.js';

type MailDeps = {
  db: PrismaService;
  tenantNotifications: TenantNotificationService;
};

type VendorRecipient = {
  email: string;
  vendorName: string;
  proposalId: string;
  vendorId: string;
};

const logger = new Logger('ProposalAwardMail');

function appBaseUrl(): string {
  return (
    process.env.CLIENT_WEB_ORIGIN?.replace(/\/$/, '') ||
    process.env.CLM_APP_BASE_URL?.replace(/\/$/, '') ||
    process.env.VITE_APP_URL?.replace(/\/$/, '') ||
    'http://localhost:4200'
  );
}

function proposalViewLink(proposalId: string): string {
  const id = encodeURIComponent(proposalId.trim());
  return `${appBaseUrl()}/proposals/view/${id}`;
}

function rfpRequestorLink(rfpId: string): string {
  const id = encodeURIComponent(rfpId.trim());
  return `${appBaseUrl()}/rfp-management/${id}?tabType=${RFP_DETAIL_TAB_NAMES.MY_REQUEST}`;
}

async function recipientFromProposal(
  db: PrismaService,
  proposal: {
    id: string;
    vendorId: string | null;
    organisations: {
      organisationName: string;
      email: string | null;
      linkedUserProfileId: string | null;
    } | null;
  },
): Promise<VendorRecipient | null> {
  const org = proposal.organisations;
  if (!org || !proposal.vendorId) return null;

  const profile = org.linkedUserProfileId
    ? await db.userProfile.findFirst({
        where: { id: org.linkedUserProfileId, isActive: true },
        select: { firstName: true, lastName: true, email: true },
      })
    : null;
  const email = profile?.email?.trim() || org.email?.trim() || '';
  if (!email) return null;

  const vendorName = org.organisationName.trim() || 'Vendor';
  return {
    email,
    vendorName,
    proposalId: proposal.id,
    vendorId: proposal.vendorId,
  };
}

function vendorContext(
  recipient: VendorRecipient,
  rfp: { rfpName: string; rfpNumber: string },
  extra: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    user_name: recipient.vendorName,
    vendor_name: recipient.vendorName,
    rfp_name: rfp.rfpName,
    rfp_number: rfp.rfpNumber,
    action_link: proposalViewLink(recipient.proposalId),
    ...extra,
  };
}

/**
 * After final AWARD: one mail per vendor (no group TO/CC), plus requestor contract-creation mail.
 * Skips silently when DB templates are missing.
 */
export async function notifyProposalAwardMails(
  deps: MailDeps,
  input: {
    rfpId: string;
    awardedProposalId: string;
    reason: string | null | undefined;
    awardedAt: Date;
  },
): Promise<number> {
  try {
    return await notifyProposalAwardMailsInner(deps, input);
  } catch (err) {
    logger.error(
      `notifyProposalAwardMails failed rfpId=${input.rfpId}`,
      err instanceof Error ? err.stack : String(err),
    );
    return 0;
  }
}

async function notifyProposalAwardMailsInner(
  deps: MailDeps,
  input: {
    rfpId: string;
    awardedProposalId: string;
    reason: string | null | undefined;
    awardedAt: Date;
  },
): Promise<number> {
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
  if (!rfp) return 0;

  const rfpName = rfp.rfpName?.trim() || rfp.rfpNumber?.trim() || 'RFP';
  const rfpNumber = rfp.rfpNumber?.trim() || '';
  const reason = input.reason?.trim() || '';
  const awardedDate = formatDisplayDate(input.awardedAt);
  const rfpBundle = { rfpName, rfpNumber };

  const proposals = await deps.db.proposalSubmissions.findMany({
    where: {
      rfpSubmissionId: input.rfpId,
      isActive: true,
      status: { not: PROPOSAL_STATUS.WITHDRAWN },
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

  let sent = 0;

  const winner = proposals.find((p) => p.id === input.awardedProposalId);
  if (winner) {
    const recipient = await recipientFromProposal(deps.db, winner);
    if (recipient) {
      const result = await emitWelcomeNotification(deps, {
        templateCode: PROPOSAL_AWARD_NOTIFICATION_TEMPLATE_CODE.AWARDED,
        recipientEmails: [recipient.email],
        context: vendorContext(recipient, rfpBundle, {
          reason,
          awarded_date: awardedDate,
        }),
        idempotencyKey: `proposal-awarded:${input.rfpId}:${recipient.proposalId}`,
      });
      if (result.emitted) sent += 1;
    }
  }

  for (const proposal of proposals) {
    if (proposal.id === input.awardedProposalId) continue;
    const recipient = await recipientFromProposal(deps.db, proposal);
    if (!recipient) continue;
    const result = await emitWelcomeNotification(deps, {
      templateCode: PROPOSAL_AWARD_NOTIFICATION_TEMPLATE_CODE.NOT_SELECTED,
      recipientEmails: [recipient.email],
      context: vendorContext(recipient, rfpBundle),
      idempotencyKey: `proposal-not-selected:${input.rfpId}:${recipient.proposalId}`,
    });
    if (result.emitted) sent += 1;
  }

  const requestorEmail = await resolveRequestorEmail(deps.db, rfp);
  if (requestorEmail) {
    const profile = rfp.userProfiles_rfpSubmissions_createdByTouserProfiles;
    const requestorName =
      `${profile?.firstName ?? ''} ${profile?.lastName ?? ''}`.trim() ||
      'Requestor';
    const winnerOrg = winner?.organisations?.organisationName?.trim() || 'Vendor';

    const result = await emitWelcomeNotification(deps, {
      templateCode:
        PROPOSAL_AWARD_NOTIFICATION_TEMPLATE_CODE.CONTRACT_CREATION_REQUIRED,
      recipientEmails: [requestorEmail],
      context: {
        user_name: requestorName,
        vendor_name: winnerOrg,
        rfp_name: rfpName,
        rfp_number: rfpNumber,
        reason,
        awarded_date: awardedDate,
        action_link: rfpRequestorLink(rfp.id),
      },
      idempotencyKey: `contract-creation-required:${input.rfpId}`,
    });
    if (result.emitted) sent += 1;
  }

  return sent;
}

async function resolveRequestorEmail(
  db: PrismaService,
  rfp: { createdBy: string | null; requesterEmail: string | null },
): Promise<string | null> {
  const fromForm = rfp.requesterEmail?.trim();
  if (fromForm && fromForm.includes('@')) return fromForm;
  return resolveProfileEmail(db, rfp.createdBy);
}
