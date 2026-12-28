import { Injectable, Logger } from '@nestjs/common';
import { InvokeCommand, LambdaClient } from '@aws-sdk/client-lambda';
import { PrismaService } from '@clm/client-database';
import {
  FORM_SUBMISSION_STATUS,
  SUBMISSION_APPROVAL_STATUS,
} from '@clm/workflow';
import { TenantNotificationService } from '@clm/notification-tenant';
import { completeApprovedLevel } from '../../form-actions/form-action-engine/segments/advance.level.js';
import type { PendingApprovalSnapshot } from '../../form-actions/form-action-engine/validators/common.validation.js';
import {
  buildWorkflowNotificationContext,
  formatDisplayDate,
} from '../../workflow-notifications/build-notification-context.js';
import { emitWorkflowNotification } from '../../workflow-notifications/emit-workflow-notification.js';
import {
  SLA_NOTIFICATION_TEMPLATE,
  WORKFLOW_NOTIFICATION_TEMPLATE_CODE,
} from '../../workflow-notifications/template-codes.js';
import {
  loadDelegateCcEmails,
  loadEligibleApprovers,
} from '../sla-eligible-approvers.js';
import { SLA_AUTO_APPROVE_COMMENT } from '../../common/constants.js';
import { ScheduledJobsService } from '../../scheduled-jobs/scheduled-jobs.service.js';
import { EsignCallbackWorkflowService } from '../../esign/esign-callback-workflow.service.js';
import { CLM_CRON_JOB } from '../clm-cron-event.js';

export type SlaAutoApproveJobResult = {
  ok: true;
  message: string;
  scanned: number;
  autoApproved: number;
  skipped: number;
  errors: number;
};

const LIVE_FORM_STATUSES = [
  FORM_SUBMISSION_STATUS.PENDING,
  FORM_SUBMISSION_STATUS.ESIGN_INITIATED,
];

@Injectable()
export class SlaAutoApproveJob {
  private readonly logger = new Logger(SlaAutoApproveJob.name);

  constructor(
    private readonly db: PrismaService,
    private readonly tenantNotifications: TenantNotificationService,
    private readonly scheduledJobs: ScheduledJobsService,
    private readonly esignCallbackWorkflow: EsignCallbackWorkflowService,
  ) {}

  async run(): Promise<SlaAutoApproveJobResult> {
    const now = new Date();
    const candidates = await this.db.submissionApprovals.findMany({
      where: {
        isActive: true,
        slaEnabled: true,
        slaAutoApproveEnabled: true,
        esignEnabled: false,
        approvalStatus: SUBMISSION_APPROVAL_STATUS.PENDING,
        isAutoApproved: false,
        slaExceedsAt: { lte: now },
        formSubmissions: {
          isActive: true,
          status: { in: LIVE_FORM_STATUSES },
        },
      },
      select: { id: true },
      orderBy: { slaExceedsAt: 'asc' },
      take: 100,
    });

    let autoApproved = 0;
    let skipped = 0;
    let errors = 0;

    for (const { id } of candidates) {
      try {
        const did = await this.processOne(id, now);
        if (did) autoApproved += 1;
        else skipped += 1;
      } catch (err) {
        errors += 1;
        this.logger.error(
          `SLA auto-approve failed approvalId=${id}`,
          err instanceof Error ? err.stack : String(err),
        );
      }
    }

    const message = `SLA auto-approve: scanned=${candidates.length} approved=${autoApproved} skipped=${skipped} errors=${errors}`;
    this.logger.log(message);
    return {
      ok: true,
      message,
      scanned: candidates.length,
      autoApproved,
      skipped,
      errors,
    };
  }

  async processOne(approvalId: string, now: Date = new Date()): Promise<boolean> {
    const pre = await this.db.submissionApprovals.findFirst({
      where: {
        id: approvalId,
        isActive: true,
        approvalStatus: SUBMISSION_APPROVAL_STATUS.PENDING,
        isAutoApproved: false,
        slaEnabled: true,
        slaAutoApproveEnabled: true,
        esignEnabled: false,
      },
    });
    if (
      !pre ||
      !pre.slaExceedsAt ||
      pre.slaExceedsAt > now ||
      !pre.submissionId ||
      !pre.workflowLevelId
    )
      return false;

    const outstandingBefore = await loadEligibleApprovers(this.db, {
      roleId: pre.roleId,
      departmentId: pre.departmentId,
      isReportingManager: pre.isReportingManager,
      submissionId: pre.submissionId,
      workflowLevelId: pre.workflowLevelId,
      groupApprovalResolution: pre.groupApprovalResolution,
      userId: pre.userId,
    });

    type TxResult = {
      did: boolean;
      formId?: string;
      formStatus?: string;
      slaExceedsAtIso?: string;
      nextApprovalId?: string | null;
    };

    const result = await this.db.$transaction(async (tx): Promise<TxResult> => {
      const locked = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id
        FROM workflow."submissionApprovals"
        WHERE id = ${approvalId}::uuid
          AND "isActive" = true
          AND "approvalStatus" = ${SUBMISSION_APPROVAL_STATUS.PENDING}
          AND "isAutoApproved" = false
          AND "slaEnabled" = true
          AND "slaAutoApproveEnabled" = true
          AND "esignEnabled" = false
          AND "slaExceedsAt" IS NOT NULL
          AND "slaExceedsAt" <= ${now}
        FOR UPDATE SKIP LOCKED
      `;
      if (!locked.length) return { did: false };

      const row = await tx.submissionApprovals.findFirst({
        where: { id: approvalId, isActive: true },
      });
      if (!row || !row.submissionId || !row.workflowLevelId) return { did: false };

      const form = await tx.formSubmission.findFirst({
        where: {
          id: row.submissionId,
          isActive: true,
          status: { in: LIVE_FORM_STATUSES },
        },
        select: { id: true },
      });
      if (!form) return { did: false };

      await tx.submissionApprovalsSubset.updateMany({
        where: {
          submissionId: row.submissionId,
          workflowLevelId: row.workflowLevelId,
          isActive: true,
          approvalStatus: SUBMISSION_APPROVAL_STATUS.PENDING,
        },
        data: {
          approvalStatus: SUBMISSION_APPROVAL_STATUS.APPROVED,
          isAutoApproved: true,
          actionAt: now,
          comments: SLA_AUTO_APPROVE_COMMENT,
          updatedAt: now,
        },
      });

      if (!row.submissionId) return { did: false };
      const approval = toPendingSnapshot({
        ...row,
        submissionId: row.submissionId,
      });
      const advance = await completeApprovedLevel(tx, {
        formId: row.submissionId,
        approval,
        actorId: null,
        comments: SLA_AUTO_APPROVE_COMMENT,
        isAutoApproved: true,
      });

      let nextApprovalId: string | null = null;
      if (
        advance.formStatus === FORM_SUBMISSION_STATUS.PENDING &&
        advance.levelCompleted
      ) {
        const next = await tx.submissionApprovals.findFirst({
          where: {
            submissionId: row.submissionId,
            isActive: true,
            approvalStatus: SUBMISSION_APPROVAL_STATUS.PENDING,
          },
          orderBy: { levelOrder: 'asc' },
          select: { id: true },
        });
        nextApprovalId = next?.id ?? null;
      }

      return {
        did: true,
        formId: row.submissionId,
        formStatus: advance.formStatus,
        slaExceedsAtIso: row.slaExceedsAt?.toISOString() ?? now.toISOString(),
        nextApprovalId,
      };
    });

    if (!result.did || !result.formId) return false;

    await this.sendNotifications({
      formId: result.formId,
      approvalId,
      slaExceedsAtIso: result.slaExceedsAtIso!,
      nextApprovalId: result.nextApprovalId ?? null,
      outstandingBefore,
      now,
    });

    if (result.formStatus === FORM_SUBMISSION_STATUS.COMPLETED) {
      await this.startOnlineFinalCountersignature(result.formId);
    }

    await this.scheduledJobs.cancelSlaForApprovalId(approvalId);
    if (result.nextApprovalId) {
      await this.scheduledJobs.syncSlaForApprovalId(result.nextApprovalId);
    }

    return true;
  }

  /**
   * Worker has no app secrets / S3 — invoke the API Lambda when
   * CLIENT_API_FUNCTION_ARN is set. Local and HTTP cron keep in-process.
   * Never throws: auto-approve is already committed.
   */
  private async startOnlineFinalCountersignature(formId: string): Promise<void> {
    const apiArn = process.env.CLIENT_API_FUNCTION_ARN?.trim();
    try {
      if (apiArn) {
        const client = new LambdaClient({});
        const out = await client.send(
          new InvokeCommand({
            FunctionName: apiArn,
            InvocationType: 'RequestResponse',
            Payload: Buffer.from(
              JSON.stringify({
                clmCronJob: CLM_CRON_JOB.INITIATE_ONLINE_FINAL,
                formId,
              }),
            ),
          }),
        );
        if (out.FunctionError) {
          const payload = out.Payload
            ? Buffer.from(out.Payload).toString('utf8')
            : '';
          this.logger.error(
            `SLA auto-approve API invoke failed formId=${formId} functionError=${out.FunctionError} ${payload}`,
          );
        }
        return;
      }
      await this.esignCallbackWorkflow.tryInitiateOnlineFinalCountersignature(
        formId,
      );
    } catch (err) {
      this.logger.error(
        `SLA auto-approve final countersignature start failed formId=${formId}`,
        err instanceof Error ? err.stack : String(err),
      );
    }
  }

  private async sendNotifications(input: {
    formId: string;
    approvalId: string;
    slaExceedsAtIso: string;
    nextApprovalId: string | null;
    outstandingBefore: Awaited<ReturnType<typeof loadEligibleApprovers>>;
    now: Date;
  }): Promise<void> {
    const deps = {
      db: this.db,
      tenantNotifications: this.tenantNotifications,
    };

    try {
      const bundle = await this.loadSubmissionBundle(input.formId);
      if (!bundle) return;

      const toEmails = input.outstandingBefore.map((a) => a.email);
      const ccEmails = await loadDelegateCcEmails(
        this.db,
        input.outstandingBefore.map((a) => a.profileId),
      );

      const context = buildWorkflowNotificationContext({
        formId: bundle.id,
        formSubmissionsCode: bundle.formSubmissionsCode,
        formTitle: bundle.formTitle,
        requestorName: bundle.requestorName,
        approverName: 'System',
        rejectionReason: null,
        submittedDate: bundle.createdAt,
        vendorName: bundle.vendorName,
      });
      const exceedsAt = new Date(input.slaExceedsAtIso);
      context.auto_approval_date = formatDisplayDate(exceedsAt);
      context.expiration_date = formatDisplayDate(exceedsAt);

      await emitWorkflowNotification(deps, {
        templateCode: SLA_NOTIFICATION_TEMPLATE.AUTO_APPROVED.code,
        recipientEmails: toEmails,
        ccEmails,
        context,
        idempotencyKey: `sla-auto-approve:${input.approvalId}:${input.slaExceedsAtIso}`,
      });

      if (!input.nextApprovalId) return;

      const next = await this.db.submissionApprovals.findFirst({
        where: { id: input.nextApprovalId, isActive: true },
      });
      if (!next || !next.submissionId || !next.workflowLevelId) return;

      const nextApprovers = await loadEligibleApprovers(
        this.db,
        {
          roleId: next.roleId,
          departmentId: next.departmentId,
          isReportingManager: next.isReportingManager,
          submissionId: next.submissionId,
          workflowLevelId: next.workflowLevelId,
          groupApprovalResolution: next.groupApprovalResolution,
          userId: next.userId,
        },
        { excludeActed: false },
      );

      const nextTo = nextApprovers.map((a) => a.email);
      const nextCc = await loadDelegateCcEmails(
        this.db,
        nextApprovers.map((a) => a.profileId),
      );

      const nextContext = buildWorkflowNotificationContext({
        formId: bundle.id,
        formSubmissionsCode: bundle.formSubmissionsCode,
        formTitle: bundle.formTitle,
        requestorName: bundle.requestorName,
        approverName: null,
        rejectionReason: null,
        submittedDate: bundle.createdAt,
        vendorName: bundle.vendorName,
        slaEnabled: next.slaEnabled,
        slaExceedsAt: next.slaExceedsAt,
        slaAutoApproveEnabled: next.slaAutoApproveEnabled,
        slaEsclateToManager: next.slaEsclateToManager,
      });

      await emitWorkflowNotification(deps, {
        templateCode: WORKFLOW_NOTIFICATION_TEMPLATE_CODE.PENDING,
        recipientEmails: nextTo,
        ccEmails: nextCc,
        context: nextContext,
        idempotencyKey: `sla-auto-approve-next:${input.nextApprovalId}:${input.now.toISOString()}`,
      });
    } catch (err) {
      this.logger.error(
        `SLA auto-approve notify failed formId=${input.formId} approvalId=${input.approvalId}`,
        err instanceof Error ? err.stack : String(err),
      );
    }
  }

  private async loadSubmissionBundle(formId: string) {
    const row = await this.db.formSubmission.findFirst({
      where: { id: formId, isActive: true },
      select: {
        id: true,
        formSubmissionsCode: true,
        createdAt: true,
        formTemplate: { select: { title: true } },
        vendor: { select: { organisationName: true } },
        createdByProfile: {
          select: { firstName: true, lastName: true },
        },
      },
    });
    if (!row) return null;
    const requestor = row.createdByProfile;
    return {
      id: row.id,
      formSubmissionsCode: row.formSubmissionsCode,
      createdAt: row.createdAt,
      formTitle: row.formTemplate.title,
      vendorName: row.vendor?.organisationName ?? null,
      requestorName: requestor
        ? `${requestor.firstName} ${requestor.lastName}`.trim()
        : null,
    };
  }
}

function toPendingSnapshot(row: {
  id: string;
  submissionId: string;
  workflowLevelId: string;
  roleId: string | null;
  userId: string | null;
  delegateUserId: string | null;
  departmentId: string | null;
  approvalStatus: string;
  isReportingManager: boolean;
  esignEnabled: boolean;
  esignInitiatedAt: Date | null;
  esignCompletedAt: Date | null;
  comments: string | null;
  approveCommentsRequired: boolean;
  approveQuestionairePopup: boolean;
  approveQuestionnaireFormTemplateId: string | null;
  rejectCommentsRequired: boolean;
  rejectQuestionnairePopup: boolean;
  rejectQuestionnaireFormTemplateId: string | null;
  referbackCommentsRequired: boolean;
  groupApprovalResolution: string | null;
  isFinalApprover: boolean;
  witnessEsignEnabled: boolean;
  witnessName: string | null;
  witnessEmail: string | null;
  levelOrder: number;
}): PendingApprovalSnapshot {
  return {
    id: row.id,
    submissionId: row.submissionId,
    workflowLevelId: row.workflowLevelId,
    roleId: row.roleId,
    userId: row.userId,
    delegateUserId: row.delegateUserId,
    departmentId: row.departmentId,
    approvalStatus: row.approvalStatus,
    isReportingManager: row.isReportingManager,
    esignEnabled: row.esignEnabled,
    esignInitiatedAt: row.esignInitiatedAt,
    esignCompletedAt: row.esignCompletedAt,
    comments: row.comments,
    approveCommentsRequired: row.approveCommentsRequired,
    approveQuestionairePopup: row.approveQuestionairePopup,
    approveQuestionnaireFormTemplateId: row.approveQuestionnaireFormTemplateId,
    rejectCommentsRequired: row.rejectCommentsRequired,
    rejectQuestionnairePopup: row.rejectQuestionnairePopup,
    rejectQuestionnaireFormTemplateId: row.rejectQuestionnaireFormTemplateId,
    referbackCommentsRequired: row.referbackCommentsRequired,
    groupApprovalResolution: row.groupApprovalResolution,
    isFinalApprover: row.isFinalApprover,
    witnessEsignEnabled: row.witnessEsignEnabled,
    witnessName: row.witnessName,
    witnessEmail: row.witnessEmail,
    levelOrder: row.levelOrder,
  };
}
