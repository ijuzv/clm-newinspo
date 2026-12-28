import { Injectable, Logger } from '@nestjs/common';
import {
  CreateScheduleCommand,
  DeleteScheduleCommand,
  ResourceNotFoundException,
  SchedulerClient,
  UpdateScheduleCommand,
  type CreateScheduleCommandInput,
} from '@aws-sdk/client-scheduler';
import { PrismaService } from '@clm/client-database';
import { RFP_STATUS, SUBMISSION_APPROVAL_STATUS } from '@clm/workflow';
import { CONTRACT_REPOSITORY_STATUS, PENDING_UPCOMING_LINKED } from '../contract-management/common/contract-status.js';
import { FORM_ACTIONS } from '../form-actions/constants/actions.js';
import {
  SCHEDULED_JOB,
  buildMessage,
  contractActivateAt,
  contractExpireAt,
  delegateExpireAt,
  rfpCloseAt,
  rfpOpenAt,
  rfpVendorReminderAt,
  scheduleName,
  shouldScheduleContractActivate,
  shouldScheduleContractExpire,
  shouldScheduleDelegateExpire,
  shouldScheduleRfpClose,
  shouldScheduleRfpOpen,
  shouldScheduleRfpVendorReminder,
  shouldScheduleSlaAutoApprove,
  shouldScheduleSlaEscalate,
  toSchedulerAtExpression,
  type ContractActivateRow,
  type ContractRow,
  type DelegateMappingRow,
  type ScheduledJobMessage,
  type SlaApprovalRow,
} from './scheduled-jobs.helpers.js';

const SLA_APPROVAL_SELECT = {
  id: true,
  submissionId: true,
  slaEnabled: true,
  slaAutoApproveEnabled: true,
  slaEsclateToManager: true,
  slaEsclateNotificationSent: true,
  esignEnabled: true,
  approvalStatus: true,
  slaExceedsAt: true,
} as const;

@Injectable()
export class ScheduledJobsService {
  private readonly logger = new Logger(ScheduledJobsService.name);
  private client: SchedulerClient | null = null;

  constructor(private readonly db: PrismaService) {}

  // --- EventBridge Scheduler (post-commit only) --------------------------------

  private isEnabled(): boolean {
    return process.env.SCHEDULER_ENABLED === 'true';
  }

  private getClient(): SchedulerClient {
    if (!this.client) {
      this.client = new SchedulerClient({
        region:
          process.env.SCHEDULER_REGION ??
          process.env.AWS_REGION ??
          'ap-southeast-2',
      });
    }
    return this.client;
  }

  private clientSlug(): string {
    return process.env.CLIENT_SLUG?.trim() || 'dev';
  }

  private scheduleGroup(): string {
    return (
      process.env.SCHEDULER_GROUP_NAME?.trim() ||
      `clm-${this.clientSlug()}`
    );
  }

  private queueArn(): string {
    const arn = process.env.SCHEDULED_JOBS_QUEUE_ARN?.trim();
    if (!arn) {
      throw new Error('SCHEDULED_JOBS_QUEUE_ARN is not set');
    }
    return arn;
  }

  private schedulerRoleArn(): string {
    const arn = process.env.SCHEDULER_TO_SQS_ROLE_ARN?.trim();
    if (!arn) {
      throw new Error('SCHEDULER_TO_SQS_ROLE_ARN is not set');
    }
    return arn;
  }

  async upsertSchedule(
    name: string,
    atUtc: Date,
    payload: ScheduledJobMessage,
  ): Promise<void> {
    if (!this.isEnabled()) {
      this.logger.debug(`Scheduler disabled — skip upsert ${name}`);
      return;
    }
    if (atUtc.getTime() <= Date.now()) {
      this.logger.debug(`Skip past schedule ${name} at ${atUtc.toISOString()}`);
      return;
    }

    const input: CreateScheduleCommandInput = {
      Name: name,
      GroupName: this.scheduleGroup(),
      ScheduleExpression: toSchedulerAtExpression(atUtc),
      ScheduleExpressionTimezone: 'UTC',
      FlexibleTimeWindow: { Mode: 'OFF' },
      ActionAfterCompletion: 'DELETE',
      Target: {
        Arn: this.queueArn(),
        RoleArn: this.schedulerRoleArn(),
        Input: JSON.stringify(payload),
      },
    };

    try {
      await this.getClient().send(new UpdateScheduleCommand(input));
      this.logger.log(`Updated schedule ${name} at ${atUtc.toISOString()}`);
    } catch (err: unknown) {
      const errName =
        err && typeof err === 'object' && 'name' in err
          ? String((err as { name: string }).name)
          : '';
      if (errName === 'ResourceNotFoundException') {
        await this.getClient().send(new CreateScheduleCommand(input));
        this.logger.log(`Created schedule ${name} at ${atUtc.toISOString()}`);
        return;
      }
      this.logger.error(
        `Failed to upsert schedule ${name}`,
        err instanceof Error ? err.stack : String(err),
      );
      throw err;
    }
  }

  async deleteSchedule(name: string): Promise<void> {
    if (!this.isEnabled()) return;
    try {
      await this.getClient().send(
        new DeleteScheduleCommand({
          Name: name,
          GroupName: this.scheduleGroup(),
        }),
      );
      this.logger.log(`Deleted schedule ${name}`);
    } catch (err) {
      if (err instanceof ResourceNotFoundException) return;
      this.logger.warn(
        `Failed to delete schedule ${name}`,
        err instanceof Error ? err.message : String(err),
      );
    }
  }

  async syncSlaAutoApprove(row: SlaApprovalRow): Promise<void> {
    const slug = this.clientSlug();
    const name = scheduleName(slug, SCHEDULED_JOB.SLA_AUTO_APPROVE, row.id);
    if (!shouldScheduleSlaAutoApprove(row)) {
      await this.deleteSchedule(name);
      return;
    }
    await this.upsertSchedule(
      name,
      row.slaExceedsAt!,
      buildMessage(slug, SCHEDULED_JOB.SLA_AUTO_APPROVE, row.id),
    );
  }

  async syncSlaEscalate(row: SlaApprovalRow): Promise<void> {
    const slug = this.clientSlug();
    const name = scheduleName(slug, SCHEDULED_JOB.SLA_ESCALATE, row.id);
    if (!shouldScheduleSlaEscalate(row)) {
      await this.deleteSchedule(name);
      return;
    }
    await this.upsertSchedule(
      name,
      row.slaExceedsAt!,
      buildMessage(slug, SCHEDULED_JOB.SLA_ESCALATE, row.id),
    );
  }

  async syncSlaSchedules(row: SlaApprovalRow): Promise<void> {
    await Promise.all([
      this.syncSlaAutoApprove(row),
      this.syncSlaEscalate(row),
    ]);
  }

  async cancelSlaSchedules(approvalId: string): Promise<void> {
    const slug = this.clientSlug();
    await Promise.all([
      this.deleteSchedule(
        scheduleName(slug, SCHEDULED_JOB.SLA_AUTO_APPROVE, approvalId),
      ),
      this.deleteSchedule(
        scheduleName(slug, SCHEDULED_JOB.SLA_ESCALATE, approvalId),
      ),
    ]);
  }

  async syncDelegateExpire(row: DelegateMappingRow): Promise<void> {
    const slug = this.clientSlug();
    const name = scheduleName(slug, SCHEDULED_JOB.DELEGATE_EXPIRE, row.id);
    if (!shouldScheduleDelegateExpire(row)) {
      await this.deleteSchedule(name);
      return;
    }
    const at = delegateExpireAt(row);
    if (!at) return;
    await this.upsertSchedule(
      name,
      at,
      buildMessage(slug, SCHEDULED_JOB.DELEGATE_EXPIRE, row.id),
    );
  }

  async cancelDelegateExpire(mappingId: string): Promise<void> {
    await this.deleteSchedule(
      scheduleName(
        this.clientSlug(),
        SCHEDULED_JOB.DELEGATE_EXPIRE,
        mappingId,
      ),
    );
  }

  async syncContractExpire(row: ContractRow): Promise<void> {
    const slug = this.clientSlug();
    const name = scheduleName(slug, SCHEDULED_JOB.CONTRACT_EXPIRE, row.id);
    if (
      !shouldScheduleContractExpire(row, CONTRACT_REPOSITORY_STATUS.ACTIVE)
    ) {
      await this.deleteSchedule(name);
      return;
    }
    const at = contractExpireAt(row);
    if (!at) return;
    await this.upsertSchedule(
      name,
      at,
      buildMessage(slug, SCHEDULED_JOB.CONTRACT_EXPIRE, row.id),
    );
  }

  async cancelContractExpire(contractId: string): Promise<void> {
    await this.deleteSchedule(
      scheduleName(
        this.clientSlug(),
        SCHEDULED_JOB.CONTRACT_EXPIRE,
        contractId,
      ),
    );
  }

  async syncContractActivate(row: ContractActivateRow): Promise<void> {
    const slug = this.clientSlug();
    const name = scheduleName(slug, SCHEDULED_JOB.CONTRACT_ACTIVATE, row.id);
    if (!shouldScheduleContractActivate(row)) {
      await this.deleteSchedule(name);
      return;
    }
    const at = contractActivateAt(row);
    if (!at) return;
    await this.upsertSchedule(
      name,
      at,
      buildMessage(slug, SCHEDULED_JOB.CONTRACT_ACTIVATE, row.id),
    );
  }

  async cancelContractActivate(contractId: string): Promise<void> {
    await this.deleteSchedule(
      scheduleName(
        this.clientSlug(),
        SCHEDULED_JOB.CONTRACT_ACTIVATE,
        contractId,
      ),
    );
  }

  async syncRfpSchedules(rfpId: string): Promise<void> {
    const row = await this.db.rfpSubmissions.findFirst({
      where: { id: rfpId },
      select: {
        id: true,
        isActive: true,
        rfpStatus: true,
        submissionStartDate: true,
        submissionDeadline: true,
      },
    });
    if (!row) {
      await this.cancelRfpSchedules(rfpId);
      return;
    }
    const slug = this.clientSlug();
    const openName = scheduleName(slug, SCHEDULED_JOB.RFP_OPEN, rfpId);
    const closeName = scheduleName(slug, SCHEDULED_JOB.RFP_CLOSE, rfpId);
    const reminderName = scheduleName(
      slug,
      SCHEDULED_JOB.RFP_VENDOR_REMINDER,
      rfpId,
    );

    if (shouldScheduleRfpOpen(row)) {
      const at = rfpOpenAt(row.submissionStartDate);
      if (at) {
        await this.upsertSchedule(
          openName,
          at,
          buildMessage(slug, SCHEDULED_JOB.RFP_OPEN, rfpId),
        );
      }
    } else {
      await this.deleteSchedule(openName);
    }

    if (shouldScheduleRfpClose(row)) {
      const at = rfpCloseAt(row.submissionDeadline);
      if (at) {
        await this.upsertSchedule(
          closeName,
          at,
          buildMessage(slug, SCHEDULED_JOB.RFP_CLOSE, rfpId),
        );
      }
    } else {
      await this.deleteSchedule(closeName);
    }

    if (shouldScheduleRfpVendorReminder(row)) {
      const at = rfpVendorReminderAt(
        row.submissionDeadline,
        row.submissionStartDate,
      );
      if (at) {
        await this.upsertSchedule(
          reminderName,
          at,
          buildMessage(slug, SCHEDULED_JOB.RFP_VENDOR_REMINDER, rfpId),
        );
      }
    } else {
      await this.deleteSchedule(reminderName);
    }
  }

  async cancelRfpSchedules(rfpId: string): Promise<void> {
    const slug = this.clientSlug();
    await Promise.all([
      this.deleteSchedule(scheduleName(slug, SCHEDULED_JOB.RFP_OPEN, rfpId)),
      this.deleteSchedule(scheduleName(slug, SCHEDULED_JOB.RFP_CLOSE, rfpId)),
      this.deleteSchedule(
        scheduleName(slug, SCHEDULED_JOB.RFP_VENDOR_REMINDER, rfpId),
      ),
    ]);
  }

  async cancelRfpOpen(rfpId: string): Promise<void> {
    await this.deleteSchedule(
      scheduleName(this.clientSlug(), SCHEDULED_JOB.RFP_OPEN, rfpId),
    );
  }

  async cancelRfpClose(rfpId: string): Promise<void> {
    await this.deleteSchedule(
      scheduleName(this.clientSlug(), SCHEDULED_JOB.RFP_CLOSE, rfpId),
    );
  }

  async cancelRfpVendorReminder(rfpId: string): Promise<void> {
    await this.deleteSchedule(
      scheduleName(
        this.clientSlug(),
        SCHEDULED_JOB.RFP_VENDOR_REMINDER,
        rfpId,
      ),
    );
  }

  // --- DB lookups (post-commit only) -------------------------------------------

  async syncSlaForApprovalId(approvalId: string): Promise<void> {
    const row = await this.db.submissionApprovals.findFirst({
      where: { id: approvalId },
      select: SLA_APPROVAL_SELECT,
    });
    if (!row || !row.submissionId) return;
    await this.syncSlaSchedules({ ...row, submissionId: row.submissionId });
  }

  async cancelSlaForApprovalId(approvalId: string): Promise<void> {
    await this.cancelSlaSchedules(approvalId);
  }

  async cancelSlaForSubmission(submissionId: string): Promise<void> {
    const rows = await this.db.submissionApprovals.findMany({
      where: { submissionId },
      select: { id: true },
    });
    await Promise.all(rows.map((r) => this.cancelSlaSchedules(r.id)));
  }

  async syncSlaForSubmissionPending(submissionId: string): Promise<void> {
    const rows = await this.db.submissionApprovals.findMany({
      where: {
        submissionId,
        approvalStatus: SUBMISSION_APPROVAL_STATUS.PENDING,
        slaExceedsAt: { not: null },
      },
      select: SLA_APPROVAL_SELECT,
    });
    await Promise.all(
      rows
        .filter((r): r is typeof r & { submissionId: string } => r.submissionId != null)
        .map((r) => this.syncSlaSchedules(r)),
    );
  }

  async syncDelegateForMappingId(mappingId: string): Promise<void> {
    const row = await this.db.delegateUserMapping.findFirst({
      where: { id: mappingId },
      select: {
        id: true,
        delegateType: true,
        isActive: true,
        delegatesTo: true,
      },
    });
    if (!row) return;
    await this.syncDelegateExpire(row);
  }

  async cancelDelegateForMappingId(mappingId: string): Promise<void> {
    await this.cancelDelegateExpire(mappingId);
  }

  async syncContractForId(contractId: string): Promise<void> {
    const row = await this.db.contractDetails.findFirst({
      where: { id: contractId },
      select: {
        id: true,
        status: true,
        contractEndDate: true,
        contractStartDate: true,
        isActive: true,
      },
    });
    if (!row) return;

    const linked = await this.db.linkedContractDetails.findFirst({
      where: {
        contractDetailId: row.id,
        ...PENDING_UPCOMING_LINKED,
      },
      orderBy: { createdAt: 'desc' },
      select: { contractStartDate: true },
    });
    const pendingUpcoming =
      row.status === CONTRACT_REPOSITORY_STATUS.UPCOMING || linked != null;

    await this.syncContractExpire({
      id: row.id,
      status: row.status,
      contractEndDate: row.contractEndDate,
      hasUpcomingLinked: pendingUpcoming,
    });

    await this.syncContractActivate({
      id: row.id,
      isActive: row.isActive,
      contractStartDate: linked?.contractStartDate ??
        (row.status === CONTRACT_REPOSITORY_STATUS.UPCOMING
          ? row.contractStartDate
          : null),
    });
  }

  async cancelContractForId(contractId: string): Promise<void> {
    await Promise.all([
      this.cancelContractExpire(contractId),
      this.cancelContractActivate(contractId),
    ]);
  }

  // --- Post-commit hooks ---------------------------------------------------------

  private runAfterCommit(task: () => Promise<void>, label: string): void {
    void task().catch((err) => {
      this.logger.error(
        `Scheduled job sync failed (${label})`,
        err instanceof Error ? err.stack : String(err),
      );
    });
  }

  afterFormAction(input: {
    action: string;
    formId: string;
    actedApprovalId: string;
    levelCompleted: boolean;
  }): void {
    this.runAfterCommit(async () => {
      await this.cancelSlaForApprovalId(input.actedApprovalId);
      if (
        input.action === FORM_ACTIONS.REJECT ||
        input.action === FORM_ACTIONS.REFER_BACK
      ) {
        await this.cancelSlaForSubmission(input.formId);
        return;
      }
      if (
        (input.action === FORM_ACTIONS.APPROVE ||
          input.action === FORM_ACTIONS.COMPLETE_STEP) &&
        input.levelCompleted
      ) {
        await this.syncSlaForSubmissionPending(input.formId);
      }
    }, `form-action:${input.action}:${input.actedApprovalId}`);
  }

  afterWorkflowStart(submissionId: string): void {
    this.runAfterCommit(
      () => this.syncSlaForSubmissionPending(submissionId),
      `workflow-start:${submissionId}`,
    );
  }

  /** Level completed and next may be pending — cancel old, sync new. */
  afterLevelAdvanced(submissionId: string, completedApprovalId: string): void {
    this.runAfterCommit(async () => {
      await this.cancelSlaForApprovalId(completedApprovalId);
      await this.syncSlaForSubmissionPending(submissionId);
    }, `level-advanced:${completedApprovalId}`);
  }

  afterReferbackResubmit(submissionId: string): void {
    this.runAfterCommit(async () => {
      await this.cancelSlaForSubmission(submissionId);
      await this.syncSlaForSubmissionPending(submissionId);
    }, `referback-resubmit:${submissionId}`);
  }

  afterEsignRestartPending(submissionId: string): void {
    this.runAfterCommit(
      () => this.syncSlaForSubmissionPending(submissionId),
      `esign-restart:${submissionId}`,
    );
  }

  afterContractPromoted(contractId: string): void {
    this.runAfterCommit(
      () => this.syncContractForId(contractId),
      `contract-promote:${contractId}`,
    );
  }

  afterContractStatusChange(contractId: string, status: string): void {
    if (
      status === CONTRACT_REPOSITORY_STATUS.ACTIVE ||
      status === CONTRACT_REPOSITORY_STATUS.UPCOMING
    ) {
      this.runAfterCommit(
        () => this.syncContractForId(contractId),
        `contract-active:${contractId}`,
      );
      return;
    }
    this.runAfterCommit(
      () => this.cancelContractForId(contractId),
      `contract-status:${contractId}`,
    );
  }

  afterDelegateMappingChange(mappingId: string): void {
    this.runAfterCommit(
      () => this.syncDelegateForMappingId(mappingId),
      `delegate:${mappingId}`,
    );
  }

  afterDelegateMappingRemoved(mappingId: string): void {
    this.runAfterCommit(
      () => this.cancelDelegateForMappingId(mappingId),
      `delegate-removed:${mappingId}`,
    );
  }

  /** Publish-approval SLA timers. Form SLA schedules are unchanged. */
  async syncRfpPublishSla(rfpId: string): Promise<void> {
    const rows = await this.db.submissionApprovals.findMany({
      where: {
        rfpSubmissionId: rfpId,
        isProposalEvaluation: false,
        isActive: true,
      },
      select: SLA_APPROVAL_SELECT,
    });
    const rfp = await this.db.rfpSubmissions.findFirst({
      where: { id: rfpId, isActive: true },
      select: { rfpStatus: true },
    });
    if (!rfp || rfp.rfpStatus !== RFP_STATUS.PENDING_APPROVAL) {
      await Promise.all(rows.map((row) => this.cancelRfpSla(row.id)));
      return;
    }
    await Promise.all(rows.map((row) => this.syncOneRfpSla(row)));
  }

  async cancelRfpSla(approvalId: string): Promise<void> {
    const slug = this.clientSlug();
    await Promise.all([
      this.deleteSchedule(
        scheduleName(slug, SCHEDULED_JOB.RFP_SLA_AUTO_APPROVE, approvalId),
      ),
      this.deleteSchedule(
        scheduleName(slug, SCHEDULED_JOB.RFP_SLA_ESCALATE, approvalId),
      ),
    ]);
  }

  private async syncOneRfpSla(
    row: SlaApprovalRow & { submissionId: string | null },
  ): Promise<void> {
    const slug = this.clientSlug();
    const asRow: SlaApprovalRow = {
      ...row,
      submissionId: row.submissionId ?? row.id,
    };
    const autoName = scheduleName(
      slug,
      SCHEDULED_JOB.RFP_SLA_AUTO_APPROVE,
      row.id,
    );
    if (!shouldScheduleSlaAutoApprove(asRow)) {
      await this.deleteSchedule(autoName);
    } else {
      await this.upsertSchedule(
        autoName,
        row.slaExceedsAt!,
        buildMessage(slug, SCHEDULED_JOB.RFP_SLA_AUTO_APPROVE, row.id),
      );
    }
    const escName = scheduleName(slug, SCHEDULED_JOB.RFP_SLA_ESCALATE, row.id);
    if (!shouldScheduleSlaEscalate(asRow)) {
      await this.deleteSchedule(escName);
    } else {
      await this.upsertSchedule(
        escName,
        row.slaExceedsAt!,
        buildMessage(slug, SCHEDULED_JOB.RFP_SLA_ESCALATE, row.id),
      );
    }
  }
}
