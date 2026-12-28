import { Logger } from '@nestjs/common';
import type { PrismaService } from '@clm/client-database';
import { SUBMISSION_APPROVAL_STATUS } from '@clm/workflow';
import { TenantNotificationService } from '@clm/notification-tenant';
import { RFP_PUBLISH_APPROVAL_SCOPE } from '../proposal-evaluation/approval-scope.js';
import {
  buildSlaSentence,
  formatDisplayDate,
} from '../workflow-notifications/build-notification-context.js';
import {
  resolveApproverEmails,
  resolveProfileEmail,
} from '../workflow-notifications/resolve-recipient-emails.js';
import { RFP_WORKFLOW_NOTIFICATION_TEMPLATE_CODE } from '../workflow-notifications/template-codes.js';
import { emitWelcomeNotification } from '../welcome-notifications/emit-welcome-notification.js';
import { RFP_DETAIL_TAB_NAMES } from './detail/constants/tab-types.js';
import { RFP_STATUS } from './rfp-status.js';

type MailDeps = {
  db: PrismaService;
  tenantNotifications: TenantNotificationService;
};

const logger = new Logger('RfpWorkflowMail');

function appBaseUrl(): string {
  return (
    process.env.CLIENT_WEB_ORIGIN?.replace(/\/$/, '') ||
    process.env.CLM_APP_BASE_URL?.replace(/\/$/, '') ||
    process.env.VITE_APP_URL?.replace(/\/$/, '') ||
    'http://localhost:4200'
  );
}

export function rfpApproverLink(rfpId: string): string {
  const id = encodeURIComponent(rfpId.trim());
  return `${appBaseUrl()}/rfp-management/${id}?tabType=${RFP_DETAIL_TAB_NAMES.APPROVE_LIST}`;
}

function rfpRequestorLink(rfpId: string): string {
  const id = encodeURIComponent(rfpId.trim());
  return `${appBaseUrl()}/rfp-management/${id}?tabType=${RFP_DETAIL_TAB_NAMES.MY_REQUEST}`;
}

async function profileDisplayName(
  db: PrismaService,
  profileId: string | null | undefined,
): Promise<string | null> {
  if (!profileId) return null;
  const profile = await db.userProfile.findFirst({
    where: { id: profileId, isActive: true },
    select: { firstName: true, lastName: true },
  });
  if (!profile) return null;
  return `${profile.firstName ?? ''} ${profile.lastName ?? ''}`.trim() || null;
}

async function loadRfpBundle(db: PrismaService, rfpId: string) {
  const row = await db.rfpSubmissions.findFirst({
    where: { id: rfpId, isActive: true },
    select: {
      id: true,
      rfpName: true,
      rfpNumber: true,
      createdBy: true,
      requesterEmail: true,
      createdAt: true,
      userProfiles_rfpSubmissions_createdByTouserProfiles: {
        select: {
          firstName: true,
          lastName: true,
          primaryManagerId: true,
          secondaryManagerId: true,
        },
      },
    },
  });
  if (!row) return null;

  const requestor = row.userProfiles_rfpSubmissions_createdByTouserProfiles;
  const requestorName = requestor
    ? `${requestor.firstName ?? ''} ${requestor.lastName ?? ''}`.trim() || null
    : null;

  return {
    id: row.id,
    rfpName: row.rfpName?.trim() || row.rfpNumber?.trim() || 'RFP',
    rfpNumber: row.rfpNumber?.trim() || '',
    createdBy: row.createdBy,
    requesterEmail: row.requesterEmail,
    submittedDate: row.createdAt,
    requestorName,
    requestorManagers: requestor
      ? {
          primaryManagerId: requestor.primaryManagerId,
          secondaryManagerId: requestor.secondaryManagerId,
        }
      : null,
  };
}

async function resolveRequestorEmail(
  db: PrismaService,
  rfp: { createdBy: string | null; requesterEmail: string | null },
): Promise<string | null> {
  const fromForm = rfp.requesterEmail?.trim();
  if (fromForm && fromForm.includes('@')) return fromForm;
  return resolveProfileEmail(db, rfp.createdBy);
}

async function dispatchPendingToCurrentApprovers(
  deps: MailDeps,
  input: { rfpId: string; idempotencyPrefix: string },
): Promise<void> {
  const rfp = await loadRfpBundle(deps.db, input.rfpId);
  if (!rfp) return;

  const pending = await deps.db.submissionApprovals.findMany({
    where: {
      rfpSubmissionId: input.rfpId,
      ...RFP_PUBLISH_APPROVAL_SCOPE,
      isActive: true,
      approvalStatus: SUBMISSION_APPROVAL_STATUS.PENDING,
    },
    include: {
      workflowLevels: { select: { delegationApproval: true } },
    },
  });
  pending.sort((a, b) => a.levelOrder - b.levelOrder);
  const current = pending[0];
  if (!current?.approvalNotificationToNextApprover) return;

  const approverEmails = await resolveApproverEmails(
    deps.db,
    {
      roleId: current.roleId,
      departmentId: current.departmentId,
      delegateUserId: current.delegateUserId,
      isReportingManager: current.isReportingManager,
      delegationEnabled: current.workflowLevels?.delegationApproval ?? false,
    },
    rfp.requestorManagers,
  );
  if (approverEmails.length === 0) return;

  const requestorEmail = await resolveRequestorEmail(deps.db, rfp);
  const context = {
    requestor_name: rfp.requestorName ?? '',
    rfp_name: rfp.rfpName,
    rfp_number: rfp.rfpNumber,
    submitted_date: formatDisplayDate(rfp.submittedDate ?? new Date()),
    action_link: rfpApproverLink(rfp.id),
    sla: buildSlaSentence({
      slaEnabled: current.slaEnabled,
      slaExceedsAt: current.slaExceedsAt,
      slaAutoApproveEnabled: current.slaAutoApproveEnabled,
      slaEsclateToManager: current.slaEsclateToManager,
    }),
  };

  await emitWelcomeNotification(deps, {
    templateCode: RFP_WORKFLOW_NOTIFICATION_TEMPLATE_CODE.PENDING,
    recipientEmails: approverEmails,
    ccEmails: requestorEmail ? [requestorEmail] : undefined,
    context,
    idempotencyKey: `${input.idempotencyPrefix}:pending:${current.id}`,
  });
}

/** After submit / refer-back resubmit — notify first pending approvers. */
export async function notifyRfpPendingOnSubmit(
  deps: MailDeps,
  rfpId: string,
): Promise<void> {
  try {
    await dispatchPendingToCurrentApprovers(deps, {
      rfpId,
      idempotencyPrefix: `rfp-submit:${rfpId}`,
    });
  } catch (err) {
    logger.error(
      `notifyRfpPendingOnSubmit failed rfpId=${rfpId}`,
      err instanceof Error ? err.stack : String(err),
    );
  }
}

/** After approve closes a level — notify next pending approvers when flags allow. */
export async function notifyRfpPendingAfterApproval(
  deps: MailDeps,
  input: {
    rfpId: string;
    actedApprovalId: string;
    formStatus: string;
    levelCompleted: boolean;
  },
): Promise<void> {
  try {
    if (!input.levelCompleted || input.formStatus !== RFP_STATUS.PENDING_APPROVAL) {
      return;
    }

    const acted = await deps.db.submissionApprovals.findFirst({
      where: { id: input.actedApprovalId, isActive: true },
      select: { id: true, approvalNotificationToNextApprover: true },
    });
    if (!acted?.approvalNotificationToNextApprover) return;

    await dispatchPendingToCurrentApprovers(deps, {
      rfpId: input.rfpId,
      idempotencyPrefix: `rfp-action:${input.rfpId}:next-after:${acted.id}`,
    });
  } catch (err) {
    logger.error(
      `notifyRfpPendingAfterApproval failed rfpId=${input.rfpId}`,
      err instanceof Error ? err.stack : String(err),
    );
  }
}

/** After refer-back — notify requestor. */
export async function notifyRfpReferBack(
  deps: MailDeps,
  input: {
    rfpId: string;
    actorProfileId: string;
    comments: string | null | undefined;
    actedApprovalId: string;
  },
): Promise<void> {
  try {
    const rfp = await loadRfpBundle(deps.db, input.rfpId);
    if (!rfp) return;

    const requestorEmail = await resolveRequestorEmail(deps.db, rfp);
    if (!requestorEmail) return;

    const approverName = await profileDisplayName(deps.db, input.actorProfileId);
    const now = new Date();

    await emitWelcomeNotification(deps, {
      templateCode: RFP_WORKFLOW_NOTIFICATION_TEMPLATE_CODE.REFER_BACK,
      recipientEmails: [requestorEmail],
      context: {
        user_name: rfp.requestorName ?? 'Requestor',
        approver_name: approverName ?? '',
        rfp_name: rfp.rfpName,
        rfp_number: rfp.rfpNumber,
        reason: input.comments?.trim() || '',
        referred_back_date: formatDisplayDate(now),
        action_link: rfpRequestorLink(rfp.id),
      },
      idempotencyKey: `rfp-action:${input.rfpId}:referback:${input.actedApprovalId}`,
    });
  } catch (err) {
    logger.error(
      `notifyRfpReferBack failed rfpId=${input.rfpId}`,
      err instanceof Error ? err.stack : String(err),
    );
  }
}

/** After reject — notify requestor. */
export async function notifyRfpRejected(
  deps: MailDeps,
  input: {
    rfpId: string;
    actorProfileId: string;
    comments: string | null | undefined;
    actedApprovalId: string;
  },
): Promise<void> {
  try {
    const rfp = await loadRfpBundle(deps.db, input.rfpId);
    if (!rfp) return;

    const requestorEmail = await resolveRequestorEmail(deps.db, rfp);
    if (!requestorEmail) return;

    const approverName = await profileDisplayName(deps.db, input.actorProfileId);
    const now = new Date();

    await emitWelcomeNotification(deps, {
      templateCode: RFP_WORKFLOW_NOTIFICATION_TEMPLATE_CODE.REJECTED,
      recipientEmails: [requestorEmail],
      context: {
        user_name: rfp.requestorName ?? 'Requestor',
        approver_name: approverName ?? '',
        rfp_name: rfp.rfpName,
        rfp_number: rfp.rfpNumber,
        reason: input.comments?.trim() || '',
        rejected_date: formatDisplayDate(now),
        action_link: rfpRequestorLink(rfp.id),
      },
      idempotencyKey: `rfp-action:${input.rfpId}:reject:${input.actedApprovalId}`,
    });
  } catch (err) {
    logger.error(
      `notifyRfpRejected failed rfpId=${input.rfpId}`,
      err instanceof Error ? err.stack : String(err),
    );
  }
}
