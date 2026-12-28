import { Logger } from '@nestjs/common';
import type { PrismaService } from '@clm/client-database';
import { TenantNotificationService } from '@clm/notification-tenant';
import { formatDisplayDate } from '../workflow-notifications/build-notification-context.js';
import { EVALUATION_NOTIFICATION_TEMPLATE_CODE } from '../workflow-notifications/template-codes.js';
import { emitWelcomeNotification } from '../welcome-notifications/emit-welcome-notification.js';
import { clipClarificationSubject } from '../rfp/rfp-clarifications.js';

type MailDeps = {
  db: PrismaService;
  tenantNotifications: TenantNotificationService;
};

const logger = new Logger('EvaluatorClarificationRequestedMail');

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

function displayName(
  firstName: string | null | undefined,
  lastName: string | null | undefined,
  fallback: string,
): string {
  return `${firstName ?? ''} ${lastName ?? ''}`.trim() || fallback;
}

/** After evaluator REQUEST_CLARIFICATION — notify the proposal vendor. */
export async function notifyEvaluatorClarificationRequested(
  deps: MailDeps,
  input: {
    rfpId: string;
    proposalId: string;
    vendorId: string;
    clarificationId: string;
    subject: string;
    closedAt: Date;
  },
): Promise<void> {
  try {
    const [rfp, org] = await Promise.all([
      deps.db.rfpSubmissions.findFirst({
        where: { id: input.rfpId, isActive: true },
        select: { rfpName: true, rfpNumber: true },
      }),
      deps.db.organisations.findFirst({
        where: { id: input.vendorId },
        select: {
          organisationName: true,
          email: true,
          linkedUserProfileId: true,
        },
      }),
    ]);
    if (!rfp || !org) return;

    const profile = org.linkedUserProfileId
      ? await deps.db.userProfile.findFirst({
          where: { id: org.linkedUserProfileId, isActive: true },
          select: { firstName: true, lastName: true, email: true },
        })
      : null;
    const email = profile?.email?.trim() || org.email?.trim() || '';
    if (!email) return;

    await emitWelcomeNotification(deps, {
      templateCode:
        EVALUATION_NOTIFICATION_TEMPLATE_CODE.CLARIFICATION_REQUESTED,
      recipientEmails: [email],
      context: {
        user_name: displayName(
          profile?.firstName,
          profile?.lastName,
          org.organisationName,
        ),
        rfp_name: rfp.rfpName?.trim() || rfp.rfpNumber || 'RFP',
        clarification_subject: clipClarificationSubject(input.subject),
        response_deadline: formatDisplayDate(input.closedAt),
        action_link: proposalViewLink(input.proposalId),
      },
      idempotencyKey: `evaluator-clarification-requested:${input.clarificationId}`,
    });
  } catch (err) {
    logger.error(
      `notifyEvaluatorClarificationRequested failed rfpId=${input.rfpId} clarificationId=${input.clarificationId}`,
      err instanceof Error ? err.stack : String(err),
    );
  }
}
