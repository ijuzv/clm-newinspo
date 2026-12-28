import type { PrismaService } from '@clm/client-database';
import { TenantNotificationService } from '@clm/notification-tenant';
import { VENDOR_NOTIFICATION_TEMPLATE_CODE } from '../workflow-notifications/template-codes.js';
import { emitWelcomeNotification } from '../welcome-notifications/emit-welcome-notification.js';
import { RFP_DETAIL_TAB_NAMES } from './detail/constants/tab-types.js';
import { clipClarificationSubject, profileDisplayName } from './rfp-clarifications.js';

function appBaseUrl(): string {
  return (
    process.env.CLIENT_WEB_ORIGIN?.replace(/\/$/, '') ||
    process.env.CLM_APP_BASE_URL?.replace(/\/$/, '') ||
    process.env.VITE_APP_URL?.replace(/\/$/, '') ||
    'http://localhost:4200'
  );
}

function rfpDetailLink(rfpId: string, tab: string): string {
  const id = encodeURIComponent(rfpId.trim());
  return `${appBaseUrl()}/rfp-management/${id}?tabType=${tab}`;
}

function proposalsLink(): string {
  return `${appBaseUrl()}/proposals`;
}

function proposalViewLink(proposalId: string): string {
  const id = encodeURIComponent(proposalId.trim());
  return `${appBaseUrl()}/proposals/view/${id}`;
}

function mailContext(input: {
  userName: string;
  rfpName: string;
  subject: string;
  actionLink: string;
}): Record<string, unknown> {
  return {
    user_name: input.userName,
    rfp_name: input.rfpName,
    clarification_subject: input.subject,
    action_link: input.actionLink,
  };
}

export type ClarificationMailDeps = {
  db: PrismaService;
  tenantNotifications: TenantNotificationService;
};

/** Future vendor-create: email the RFP requestor. */
export async function emitClarificationRaised(
  deps: ClarificationMailDeps,
  input: {
    rfpId: string;
    questionId: string;
    questionText: string | null;
  },
): Promise<void> {
  const rfp = await deps.db.rfpSubmissions.findFirst({
    where: { id: input.rfpId, isActive: true },
    select: {
      rfpName: true,
      rfpNumber: true,
      requesterEmail: true,
      requesterName: true,
      createdBy: true,
      userProfiles_rfpSubmissions_createdByTouserProfiles: {
        select: { firstName: true, lastName: true, email: true },
      },
    },
  });
  if (!rfp) return;
  const profile = rfp.userProfiles_rfpSubmissions_createdByTouserProfiles;
  const email = profile?.email?.trim() || rfp.requesterEmail?.trim() || '';
  if (!email) return;
  const name = profileDisplayName(
    profile,
    rfp.requesterName?.trim() || email,
  );
  await emitWelcomeNotification(deps, {
    templateCode: VENDOR_NOTIFICATION_TEMPLATE_CODE.CLARIFICATION_RAISED,
    recipientEmails: [email],
    context: mailContext({
      userName: name,
      rfpName: rfp.rfpName?.trim() || rfp.rfpNumber || 'RFP',
      subject: clipClarificationSubject(input.questionText),
      actionLink: rfpDetailLink(
        input.rfpId,
        RFP_DETAIL_TAB_NAMES.MY_REQUEST,
      ),
    }),
    idempotencyKey: `clarification-raised:${input.questionId}`,
  });
}

/** After POST /respond: email the person who raised the question. */
export async function emitClarificationResponded(
  deps: ClarificationMailDeps,
  input: {
    rfpId: string;
    questionId: string;
    questionText: string | null;
    raisedById: string | null;
    vendorId: string | null;
  },
): Promise<void> {
  const rfp = await deps.db.rfpSubmissions.findFirst({
    where: { id: input.rfpId, isActive: true },
    select: { rfpName: true, rfpNumber: true },
  });
  if (!rfp) return;

  let email = '';
  let name = '';
  if (input.raisedById) {
    const profile = await deps.db.userProfile.findFirst({
      where: { id: input.raisedById, isActive: true },
      select: { firstName: true, lastName: true, email: true },
    });
    email = profile?.email?.trim() || '';
    name = profileDisplayName(profile, email);
  }
  if (!email && input.vendorId) {
    const org = await deps.db.organisations.findFirst({
      where: { id: input.vendorId },
      select: {
        organisationName: true,
        email: true,
        linkedUserProfileId: true,
      },
    });
    if (org?.linkedUserProfileId) {
      const linked = await deps.db.userProfile.findFirst({
        where: { id: org.linkedUserProfileId, isActive: true },
        select: { firstName: true, lastName: true, email: true },
      });
      email = linked?.email?.trim() || org.email?.trim() || '';
      name = profileDisplayName(linked, org.organisationName);
    } else {
      email = org?.email?.trim() || '';
      name = org?.organisationName?.trim() || email;
    }
  }
  if (!email) return;

  let actionLink = proposalsLink();
  if (input.vendorId) {
    const proposal = await deps.db.proposalSubmissions.findFirst({
      where: {
        rfpSubmissionId: input.rfpId,
        vendorId: input.vendorId,
        isActive: true,
      },
      select: { id: true },
      orderBy: { createdAt: 'desc' },
    });
    if (proposal) actionLink = proposalViewLink(proposal.id);
  }

  await emitWelcomeNotification(deps, {
    templateCode: VENDOR_NOTIFICATION_TEMPLATE_CODE.CLARIFICATION_RESPONDED,
    recipientEmails: [email],
    context: mailContext({
      userName: name || email,
      rfpName: rfp.rfpName?.trim() || rfp.rfpNumber || 'RFP',
      subject: clipClarificationSubject(input.questionText),
      actionLink,
    }),
    idempotencyKey: `clarification-responded:${input.questionId}`,
  });
}

/** After vendor POST proposal-clarification /respond: email the evaluator who asked. */
export async function emitEvaluatorClarificationResponded(
  deps: ClarificationMailDeps,
  input: {
    rfpId: string;
    questionId: string;
    question: string;
    requestedById: string;
    vendorName: string | null;
  },
): Promise<void> {
  const rfp = await deps.db.rfpSubmissions.findFirst({
    where: { id: input.rfpId, isActive: true },
    select: { rfpName: true, rfpNumber: true },
  });
  if (!rfp) return;
  const profile = await deps.db.userProfile.findFirst({
    where: { id: input.requestedById, isActive: true },
    select: { firstName: true, lastName: true, email: true },
  });
  const email = profile?.email?.trim() || '';
  if (!email) return;
  await emitWelcomeNotification(deps, {
    templateCode:
      VENDOR_NOTIFICATION_TEMPLATE_CODE.EVALUATOR_CLARIFICATION_RESPONDED,
    recipientEmails: [email],
    context: {
      ...mailContext({
        userName: profileDisplayName(profile, email),
        rfpName: rfp.rfpName?.trim() || rfp.rfpNumber || 'RFP',
        subject: clipClarificationSubject(input.question),
        actionLink: rfpDetailLink(
          input.rfpId,
          RFP_DETAIL_TAB_NAMES.APPROVE_LIST,
        ),
      }),
      vendor_name: input.vendorName?.trim() || 'Vendor',
    },
    idempotencyKey: `proposal-clarification-responded:${input.questionId}`,
  });
}
