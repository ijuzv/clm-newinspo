import { Logger } from '@nestjs/common';
import type { PrismaService } from '@clm/client-database';
import { SUBMISSION_APPROVAL_STATUS } from '@clm/workflow';
import { TenantNotificationService } from '@clm/notification-tenant';
import { RFP_EVALUATION_APPROVAL_SCOPE } from './approval-scope.js';
import {
  buildSlaSentence,
  formatDisplayDate,
} from '../workflow-notifications/build-notification-context.js';
import {
  resolveApproverEmails,
  resolveApproverOwnerProfileIds,
  resolveProfileEmail,
} from '../workflow-notifications/resolve-recipient-emails.js';
import { EVALUATION_NOTIFICATION_TEMPLATE_CODE } from '../workflow-notifications/template-codes.js';
import { emitWorkflowNotification } from '../workflow-notifications/emit-workflow-notification.js';
import { emitWelcomeNotification } from '../welcome-notifications/emit-welcome-notification.js';
import { RFP_DETAIL_TAB_NAMES } from '../rfp/detail/constants/tab-types.js';
import { loadDelegateCcEmails } from '../cron/sla-eligible-approvers.js';
import { RFP_STATUS } from '../rfp/rfp-status.js';

type MailDeps = {
  db: PrismaService;
  tenantNotifications: TenantNotificationService;
};

const logger = new Logger('EvaluationPendingMail');

function appBaseUrl(): string {
  return (
    process.env.CLIENT_WEB_ORIGIN?.replace(/\/$/, '') ||
    process.env.CLM_APP_BASE_URL?.replace(/\/$/, '') ||
    process.env.VITE_APP_URL?.replace(/\/$/, '') ||
    'http://localhost:4200'
  );
}

function evaluationApproverLink(rfpId: string): string {
  const id = encodeURIComponent(rfpId.trim());
  return `${appBaseUrl()}/rfp-management/${id}?tabType=${RFP_DETAIL_TAB_NAMES.APPROVE_LIST}`;
}

async function loadRfpBundle(db: PrismaService, rfpId: string) {
  const row = await db.rfpSubmissions.findFirst({
    where: { id: rfpId, isActive: true },
    select: {
      id: true,
      rfpName: true,
      rfpNumber: true,
      rfpStatus: true,
      createdBy: true,
      requesterEmail: true,
      evaluationStartDate: true,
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
    rfpStatus: row.rfpStatus,
    rfpName: row.rfpName?.trim() || row.rfpNumber?.trim() || 'RFP',
    rfpNumber: row.rfpNumber?.trim() || '',
    createdBy: row.createdBy,
    requesterEmail: row.requesterEmail,
    evaluationStartDate: row.evaluationStartDate,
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

async function dispatchPendingToCurrentEvaluators(
  deps: MailDeps,
  input: {
    rfpId: string;
    idempotencyPrefix: string;
    evaluationDate: Date;
  },
): Promise<void> {
  const rfp = await loadRfpBundle(deps.db, input.rfpId);
  if (!rfp || rfp.rfpStatus !== RFP_STATUS.UNDER_EVALUATION) return;

  const pending = await deps.db.submissionApprovals.findMany({
    where: {
      rfpSubmissionId: input.rfpId,
      ...RFP_EVALUATION_APPROVAL_SCOPE,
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
    evaluation_date: formatDisplayDate(input.evaluationDate),
    action_link: evaluationApproverLink(rfp.id),
    sla: buildSlaSentence({
      slaEnabled: current.slaEnabled,
      slaExceedsAt: current.slaExceedsAt,
      slaAutoApproveEnabled: current.slaAutoApproveEnabled,
      slaEsclateToManager: current.slaEsclateToManager,
    }),
  };

  await emitWelcomeNotification(deps, {
    templateCode: EVALUATION_NOTIFICATION_TEMPLATE_CODE.PENDING,
    recipientEmails: approverEmails,
    ccEmails: requestorEmail ? [requestorEmail] : undefined,
    context,
    idempotencyKey: `${input.idempotencyPrefix}:pending:${current.id}`,
  });
}

/** After evaluation workflow starts — notify first pending evaluators. */
export async function notifyEvaluationPendingOnStart(
  deps: MailDeps,
  input: { rfpId: string },
): Promise<void> {
  try {
    const rfp = await loadRfpBundle(deps.db, input.rfpId);
    if (!rfp || rfp.rfpStatus !== RFP_STATUS.UNDER_EVALUATION) return;

    const evaluationDate = rfp.evaluationStartDate ?? new Date();
    await dispatchPendingToCurrentEvaluators(deps, {
      rfpId: input.rfpId,
      idempotencyPrefix: `eval-start:${input.rfpId}`,
      evaluationDate,
    });
  } catch (err) {
    logger.error(
      `notifyEvaluationPendingOnStart failed rfpId=${input.rfpId}`,
      err instanceof Error ? err.stack : String(err),
    );
  }
}

/** After a level completes — notify next pending evaluators when flags allow. */
export async function notifyEvaluationPendingAfterLevelAdvance(
  deps: MailDeps,
  input: { rfpId: string; completedApprovalId: string },
): Promise<void> {
  try {
    const rfp = await loadRfpBundle(deps.db, input.rfpId);
    if (!rfp || rfp.rfpStatus !== RFP_STATUS.UNDER_EVALUATION) return;

    const completed = await deps.db.submissionApprovals.findFirst({
      where: { id: input.completedApprovalId, isActive: true },
      select: { id: true, approvalNotificationToNextApprover: true },
    });
    if (!completed?.approvalNotificationToNextApprover) return;

    await dispatchPendingToCurrentEvaluators(deps, {
      rfpId: input.rfpId,
      idempotencyPrefix: `eval-action:${input.rfpId}:next-after:${completed.id}`,
      evaluationDate: new Date(),
    });
  } catch (err) {
    logger.error(
      `notifyEvaluationPendingAfterLevelAdvance failed rfpId=${input.rfpId}`,
      err instanceof Error ? err.stack : String(err),
    );
  }
}

/** Manual admin escalation — notify final pending eval approvers (delegates CC). */
export async function notifyFinalAwardEscalation(
  deps: MailDeps,
  input: { rfpId: string; comment?: string | null },
): Promise<void> {
  const rfp = await loadRfpBundle(deps.db, input.rfpId);
  if (!rfp || rfp.rfpStatus !== RFP_STATUS.UNDER_EVALUATION) return;

  const pending = await deps.db.submissionApprovals.findFirst({
    where: {
      rfpSubmissionId: input.rfpId,
      ...RFP_EVALUATION_APPROVAL_SCOPE,
      isActive: true,
      approvalStatus: SUBMISSION_APPROVAL_STATUS.PENDING,
      isFinalApprover: true,
    },
    include: {
      workflowLevels: { select: { delegationApproval: true } },
    },
    orderBy: { levelOrder: 'asc' },
  });
  if (!pending) return;

  const approverEmails = await resolveApproverEmails(
    deps.db,
    {
      roleId: pending.roleId,
      departmentId: pending.departmentId,
      delegateUserId: pending.delegateUserId,
      isReportingManager: pending.isReportingManager,
      delegationEnabled: pending.workflowLevels?.delegationApproval ?? false,
    },
    rfp.requestorManagers,
  );
  if (approverEmails.length === 0) return;

  const ownerProfileIds = await resolveApproverOwnerProfileIds(
    deps.db,
    {
      roleId: pending.roleId,
      departmentId: pending.departmentId,
      delegateUserId: pending.delegateUserId,
      isReportingManager: pending.isReportingManager,
    },
    rfp.requestorManagers,
  );
  const ccEmails = await loadDelegateCcEmails(deps.db, ownerProfileIds);

  const escalationReason = input.comment?.trim() || '';
  const label =
    [rfp.rfpName, rfp.rfpNumber].filter(Boolean).join(' · ') || 'RFP';
  const context = {
    rfp_name: rfp.rfpName,
    rfp_number: rfp.rfpNumber,
    // Catalog fallback (WORKFLOW_ASSIGNED) uses workflowName when DB template missing.
    workflowName: label,
    action_link: evaluationApproverLink(rfp.id),
    message: escalationReason,
    escalation_reason: escalationReason,
  };

  // Unique per click so each escalate sends mail (outbox dedupes on this key).
  await emitWorkflowNotification(deps, {
    templateCode: EVALUATION_NOTIFICATION_TEMPLATE_CODE.FINAL_AWARD_ESCALATION,
    recipientEmails: approverEmails,
    ccEmails,
    context,
    idempotencyKey: `eval-final-escalation:${input.rfpId}:${pending.id}:${Date.now()}`,
  });
}
