import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import {
  FORM_SUBMISSION_STATUS,
  SUBMISSION_APPROVAL_STATUS,
} from '@clm/workflow';
import { TenantNotificationService } from '@clm/notification-tenant';
import type { FormActionType } from '../form-actions/constants/actions.js';
import { FORM_ACTIONS } from '../form-actions/constants/actions.js';
import {
  buildWorkflowNotificationContext,
  formatDisplayDate,
} from './build-notification-context.js';
import { emitWorkflowNotification } from './emit-workflow-notification.js';
import {
  resolveApproverEmails,
  resolveProfileEmail,
} from './resolve-recipient-emails.js';
import { shouldSendMidLevelApprovedToRequestor } from './mid-level-approved.guard.js';
import { WORKFLOW_NOTIFICATION_TEMPLATE_CODE } from './template-codes.js';

export type NotifyAfterFormActionInput = {
  action: FormActionType;
  formId: string;
  actorId: string;
  actedApprovalId: string;
  formStatus: string;
  levelCompleted: boolean;
};

export type NotifyAfterEsignLevelAdvancedInput = {
  formId: string;
  actedApprovalId: string;
  /** Approver / signer profile when known (e-sign callback may omit). */
  actorId?: string | null;
};

/**
 * Workflow email notifications: DB templates + tenant outbox (same pipeline as /notifications/test-email).
 * Failures are logged only — never fail the form-action HTTP response.
 */
@Injectable()
export class WorkflowNotificationService {
  private readonly logger = new Logger(WorkflowNotificationService.name);

  constructor(
    private readonly db: PrismaService,
    private readonly tenantNotifications: TenantNotificationService,
  ) {}

  /** After submit / workflow instantiate — notify first pending approvers. */
  async notifyFirstPendingApprovers(formId: string): Promise<void> {
    try {
      await this.dispatchPendingToCurrentApprovers(formId, `submit:${formId}`);
    } catch (err) {
      this.logger.error(
        `notifyFirstPendingApprovers failed formId=${formId}`,
        err instanceof Error ? err.stack : String(err),
      );
    }
  }

  /** After POST /form-actions — requestor and/or next approvers per level snapshot flags. */
  async notifyAfterFormAction(input: NotifyAfterFormActionInput): Promise<void> {
    try {
      await this.notifyAfterFormActionInner(input);
    } catch (err) {
      this.logger.error(
        `notifyAfterFormAction failed formId=${input.formId} action=${input.action}`,
        err instanceof Error ? err.stack : String(err),
      );
    }
  }

  private async notifyAfterFormActionInner(
    input: NotifyAfterFormActionInput,
  ): Promise<void> {
    const acted = await this.db.submissionApprovals.findFirst({
      where: { id: input.actedApprovalId, isActive: true },
      select: {
        id: true,
        submissionId: true,
        comments: true,
        approvalNotificationToRequester: true,
        approvalNotificationToNextApprover: true,
        isFinalApprover: true,
      },
    });
    if (!acted) return;

    const submission = await this.loadSubmissionBundle(input.formId);
    if (!submission) return;

    const actorName = await this.profileDisplayName(input.actorId);
    const context = buildWorkflowNotificationContext({
      formId: submission.id,
      formSubmissionsCode: submission.formSubmissionsCode,
      formTitle: submission.formTitle,
      requestorName: submission.requestorName,
      approverName: actorName,
      rejectionReason: acted.comments,
      submittedDate: submission.createdAt,
      vendorName: submission.vendorName,
    });

    const deps = { db: this.db, tenantNotifications: this.tenantNotifications };

    if (input.action === FORM_ACTIONS.REJECT) {
      const email = await resolveProfileEmail(this.db, submission.createdBy);
      if (!email) return;
      await emitWorkflowNotification(deps, {
        templateCode: WORKFLOW_NOTIFICATION_TEMPLATE_CODE.REJECTED,
        recipientEmails: [email],
        context,
        idempotencyKey: `form-action:${input.formId}:reject:${acted.id}`,
      });
      return;
    }

    if (input.action === FORM_ACTIONS.REFER_BACK) {
      const email = await resolveProfileEmail(this.db, submission.createdBy);
      if (!email) return;
      await emitWorkflowNotification(deps, {
        templateCode: WORKFLOW_NOTIFICATION_TEMPLATE_CODE.REFER_BACK,
        recipientEmails: [email],
        context,
        idempotencyKey: `form-action:${input.formId}:referback:${acted.id}`,
      });
      return;
    }

    if (
      input.action !== FORM_ACTIONS.APPROVE &&
      input.action !== FORM_ACTIONS.COMPLETE_STEP
    ) {
      return;
    }

    if (acted.approvalNotificationToRequester) {
      const requestorEmail = await this.resolveRequestorEmail({
        createdBy: submission.createdBy,
        requestorEmail: submission.requestorEmail,
      });
      // Skip esign_initiated (deferred until sign completes + next opens) and
      // terminal statuses (notifyCompleted / notifyExecuted).
      if (
        requestorEmail &&
        shouldSendMidLevelApprovedToRequestor(input.formStatus)
      ) {
        await emitWorkflowNotification(deps, {
          templateCode: WORKFLOW_NOTIFICATION_TEMPLATE_CODE.APPROVED,
          recipientEmails: [requestorEmail],
          context,
          idempotencyKey: `form-action:${input.formId}:approve-requester:${acted.id}:${input.formStatus}`,
        });
      }
    }

    // Next level: only when this approve closed the level and form is still in flight (not e-sign stub path).
    if (
      input.levelCompleted &&
      input.formStatus === FORM_SUBMISSION_STATUS.PENDING &&
      acted.approvalNotificationToNextApprover
    ) {
      await this.dispatchPendingToCurrentApprovers(
        input.formId,
        `form-action:${input.formId}:next-after:${acted.id}`,
      );
    }
  }

  /**
   * Mid-level e-sign finished: form is pending and next level is open.
   * Same requestor `approved` + next `pending` flags as notifyAfterFormAction (no-esign path).
   */
  async notifyAfterEsignLevelAdvancedToNext(
    input: NotifyAfterEsignLevelAdvancedInput,
  ): Promise<void> {
    try {
      await this.notifyAfterEsignLevelAdvancedToNextInner(input);
    } catch (err) {
      this.logger.error(
        `notifyAfterEsignLevelAdvancedToNext failed formId=${input.formId}`,
        err instanceof Error ? err.stack : String(err),
      );
    }
  }

  private async notifyAfterEsignLevelAdvancedToNextInner(
    input: NotifyAfterEsignLevelAdvancedInput,
  ): Promise<void> {
    const acted = await this.db.submissionApprovals.findFirst({
      where: { id: input.actedApprovalId, isActive: true },
      select: {
        id: true,
        comments: true,
        approvalNotificationToRequester: true,
        approvalNotificationToNextApprover: true,
        userId: true,
      },
    });
    if (!acted) return;

    const submission = await this.loadSubmissionBundle(input.formId);
    if (!submission) return;

    const actorId = input.actorId?.trim() || acted.userId;
    const actorName = actorId ? await this.profileDisplayName(actorId) : null;
    const context = buildWorkflowNotificationContext({
      formId: submission.id,
      formSubmissionsCode: submission.formSubmissionsCode,
      formTitle: submission.formTitle,
      requestorName: submission.requestorName,
      approverName: actorName,
      rejectionReason: acted.comments,
      submittedDate: submission.createdAt,
      vendorName: submission.vendorName,
    });
    const deps = { db: this.db, tenantNotifications: this.tenantNotifications };

    if (acted.approvalNotificationToRequester) {
      const requestorEmail = await this.resolveRequestorEmail({
        createdBy: submission.createdBy,
        requestorEmail: submission.requestorEmail,
      });
      if (requestorEmail) {
        await emitWorkflowNotification(deps, {
          templateCode: WORKFLOW_NOTIFICATION_TEMPLATE_CODE.APPROVED,
          recipientEmails: [requestorEmail],
          context,
          idempotencyKey: `esign-advanced:${input.formId}:approve-requester:${acted.id}`,
        });
      }
    }

    if (acted.approvalNotificationToNextApprover) {
      await this.dispatchPendingToCurrentApprovers(
        input.formId,
        `esign-advanced:${input.formId}:next-after:${acted.id}`,
      );
    }
  }

  /** After form status → completed (e-sign finished / terminal without CP execute). */
  async notifyCompleted(formId: string): Promise<void> {
    try {
      const submission = await this.loadSubmissionBundle(formId);
      if (!submission) {
        this.logger.warn(`notifyCompleted skipped — no submission formId=${formId}`);
        return;
      }
      const email = await this.resolveRequestorEmail(submission);
      if (!email) {
        this.logger.warn(
          `notifyCompleted skipped — no requestor email formId=${formId}`,
        );
        return;
      }

      const context = buildWorkflowNotificationContext({
        formId: submission.id,
        formSubmissionsCode: submission.formSubmissionsCode,
        formTitle: submission.formTitle,
        requestorName: submission.requestorName,
        approverName: null,
        rejectionReason: null,
        submittedDate: submission.createdAt,
        vendorName: submission.vendorName,
        tab: 'myRequest',
      });

      await emitWorkflowNotification(
        { db: this.db, tenantNotifications: this.tenantNotifications },
        {
          templateCode: WORKFLOW_NOTIFICATION_TEMPLATE_CODE.COMPLETED,
          recipientEmails: [email],
          context,
          idempotencyKey: `form-completed:${formId}`,
        },
      );
    } catch (err) {
      this.logger.error(
        `notifyCompleted failed formId=${formId}`,
        err instanceof Error ? err.stack : String(err),
      );
    }
  }

  /** After form status → executed (DocuSeal run complete or offline signed upload). */
  async notifyExecuted(formId: string): Promise<void> {
    try {
      const submission = await this.loadSubmissionBundle(formId);
      if (!submission) {
        this.logger.warn(`notifyExecuted skipped — no submission formId=${formId}`);
        return;
      }
      const email = await this.resolveRequestorEmail(submission);
      if (!email) {
        this.logger.warn(
          `notifyExecuted skipped — no requestor email formId=${formId}`,
        );
        return;
      }

      const now = new Date();
      const context = buildWorkflowNotificationContext({
        formId: submission.id,
        formSubmissionsCode: submission.formSubmissionsCode,
        formTitle: submission.formTitle,
        requestorName: submission.requestorName,
        approverName: null,
        rejectionReason: null,
        submittedDate: submission.createdAt,
        vendorName: submission.vendorName,
        tab: 'myRequest',
      });
      context.fulfilled_date = formatDisplayDate(now);

      await emitWorkflowNotification(
        { db: this.db, tenantNotifications: this.tenantNotifications },
        {
          templateCode: WORKFLOW_NOTIFICATION_TEMPLATE_CODE.EXECUTED,
          recipientEmails: [email],
          context,
          idempotencyKey: `form-executed:${formId}`,
        },
      );
    } catch (err) {
      this.logger.error(
        `notifyExecuted failed formId=${formId}`,
        err instanceof Error ? err.stack : String(err),
      );
    }
  }

  /** Prefer form.requestorEmail, fall back to createdBy profile email. */
  private async resolveRequestorEmail(submission: {
    createdBy: string | null;
    requestorEmail: string | null;
  }): Promise<string | null> {
    const fromForm = submission.requestorEmail?.trim();
    if (fromForm && fromForm.includes('@')) return fromForm;
    return resolveProfileEmail(this.db, submission.createdBy);
  }

  private async dispatchPendingToCurrentApprovers(
    formId: string,
    idempotencyPrefix: string,
  ): Promise<void> {
    const submission = await this.loadSubmissionBundle(formId);
    if (!submission) return;

    const pending = await this.db.submissionApprovals.findMany({
      where: {
        submissionId: formId,
        isActive: true,
        approvalStatus: SUBMISSION_APPROVAL_STATUS.PENDING,
      },
      include: {
        workflowLevels: { select: { delegationApproval: true } },
      },
    });
    pending.sort((a, b) => a.levelOrder - b.levelOrder);
    const current = pending[0];
    if (!current) return;

    if (!current.approvalNotificationToNextApprover) return;

    const emails = await resolveApproverEmails(
      this.db,
      {
        roleId: current.roleId,
        departmentId: current.departmentId,
        delegateUserId: current.delegateUserId,
        isReportingManager: current.isReportingManager,
        delegationEnabled: current.workflowLevels?.delegationApproval ?? false,
      },
      submission.requestorManagers,
    );

    const context = buildWorkflowNotificationContext({
      formId: submission.id,
      formSubmissionsCode: submission.formSubmissionsCode,
      formTitle: submission.formTitle,
      requestorName: submission.requestorName,
      approverName: null,
      rejectionReason: null,
      submittedDate: submission.createdAt,
      vendorName: submission.vendorName,
      slaEnabled: current.slaEnabled,
      slaExceedsAt: current.slaExceedsAt,
      slaAutoApproveEnabled: current.slaAutoApproveEnabled,
      slaEsclateToManager: current.slaEsclateToManager,
    });

    await emitWorkflowNotification(
      { db: this.db, tenantNotifications: this.tenantNotifications },
      {
        templateCode: WORKFLOW_NOTIFICATION_TEMPLATE_CODE.PENDING,
        recipientEmails: emails,
        context,
        idempotencyKey: `${idempotencyPrefix}:pending:${current.id}`,
      },
    );
  }

  private async loadSubmissionBundle(formId: string) {
    const row = await this.db.formSubmission.findFirst({
      where: { id: formId, isActive: true },
      select: {
        id: true,
        formSubmissionsCode: true,
        createdBy: true,
        createdAt: true,
        requestorEmail: true,
        requestorName: true,
        formTemplate: { select: { title: true } },
        vendor: {
          select: { organisationName: true },
        },
        createdByProfile: {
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

    const requestor = row.createdByProfile;
    const requestorName =
      row.requestorName?.trim() ||
      (requestor
        ? `${requestor.firstName} ${requestor.lastName}`.trim()
        : null);

    return {
      id: row.id,
      formSubmissionsCode: row.formSubmissionsCode,
      createdBy: row.createdBy,
      createdAt: row.createdAt,
      requestorEmail: row.requestorEmail,
      formTitle: row.formTemplate.title,
      vendorName: row.vendor?.organisationName ?? null,
      requestorName,
      requestorManagers: requestor
        ? {
            primaryManagerId: requestor.primaryManagerId,
            secondaryManagerId: requestor.secondaryManagerId,
          }
        : null,
    };
  }

  private async profileDisplayName(profileId: string): Promise<string | null> {
    const profile = await this.db.userProfile.findFirst({
      where: { id: profileId, isActive: true },
      select: { firstName: true, lastName: true },
    });
    if (!profile) return null;
    return `${profile.firstName} ${profile.lastName}`.trim() || null;
  }
}
