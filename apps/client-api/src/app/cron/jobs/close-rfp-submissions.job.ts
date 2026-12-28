import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import { TenantNotificationService } from '@clm/notification-tenant';
import { RFP_START_SOURCE, RFP_STATUS } from '../../rfp/rfp-status.js';
import { closeAfterDeadlineNextStatus } from '../../rfp/rfp-deadline.js';
import { emitRfpDeadlineMails } from '../../rfp/rfp-deadline-mail.js';
import { emitProposalSubmissionClosedMails } from '../../rfp/proposal-submission-closed-mail.js';
import { ProposalEvaluationStartService } from '../../proposal-evaluation/proposal-evaluation-start.service.js';
import { ScheduledJobsService } from '../../scheduled-jobs/scheduled-jobs.service.js';
import { toUtcDateOnly } from '../../scheduled-jobs/scheduled-jobs.helpers.js';

export type CloseRfpSubmissionsJobResult = {
  ok: true;
  message: string;
  rfpsClosed: number;
  rfpsMovedToUnderEvaluation: number;
  rfpsNoProposalsReceived: number;
  evaluationWorkflowsStarted: number;
};

@Injectable()
export class CloseRfpSubmissionsJob {
  private readonly logger = new Logger(CloseRfpSubmissionsJob.name);

  constructor(
    private readonly db: PrismaService,
    private readonly evaluationStart: ProposalEvaluationStartService,
    private readonly tenantNotifications: TenantNotificationService,
    private readonly scheduledJobs: ScheduledJobsService,
  ) {}

  async run(): Promise<CloseRfpSubmissionsJobResult> {
    const today = toUtcDateOnly(new Date());

    const openPastDeadline = await this.db.rfpSubmissions.findMany({
      where: {
        isActive: true,
        rfpStatus: RFP_STATUS.OPEN,
        submissionDeadline: { lt: today },
      },
      select: { id: true },
    });

    let rfpsClosed = 0;
    let rfpsMovedToUnderEvaluation = 0;
    let rfpsNoProposalsReceived = 0;
    let evaluationWorkflowsStarted = 0;
    const handled = new Set<string>();

    for (const { id } of openPastDeadline) {
      const result = await this.processOne(id);
      handled.add(id);
      rfpsClosed += result.closed;
      rfpsMovedToUnderEvaluation += result.evaluated;
      rfpsNoProposalsReceived += result.noProposals;
    }

    const leftoverClosed = await this.db.rfpSubmissions.findMany({
      where: { isActive: true, rfpStatus: RFP_STATUS.CLOSED },
      select: { id: true },
    });
    for (const { id } of leftoverClosed) {
      if (handled.has(id)) continue;
      const result = await this.processOne(id);
      handled.add(id);
      rfpsMovedToUnderEvaluation += result.evaluated;
      rfpsNoProposalsReceived += result.noProposals;
    }

    const underEval = await this.db.rfpSubmissions.findMany({
      where: {
        isActive: true,
        rfpStatus: RFP_STATUS.UNDER_EVALUATION,
      },
      select: { id: true },
    });
    for (const { id } of underEval) {
      if (handled.has(id)) continue;
      const started = await this.evaluationStart.startForRfp(id);
      evaluationWorkflowsStarted += started.started;
    }

    const message =
      `Closed ${rfpsClosed} RFP(s), moved ${rfpsMovedToUnderEvaluation} to under evaluation, ` +
      `${rfpsNoProposalsReceived} no proposals received, ` +
      `started ${evaluationWorkflowsStarted} proposal evaluation workflow(s).`;
    this.logger.log(message);
    return {
      ok: true,
      message,
      rfpsClosed,
      rfpsMovedToUnderEvaluation,
      rfpsNoProposalsReceived,
      evaluationWorkflowsStarted,
    };
  }

  async processOne(rfpId: string): Promise<{
    closed: number;
    evaluated: number;
    noProposals: number;
  }> {
    const today = toUtcDateOnly(new Date());
    const now = new Date();
    const row = await this.db.rfpSubmissions.findFirst({
      where: { id: rfpId, isActive: true },
      select: { id: true, rfpStatus: true, submissionDeadline: true },
    });
    if (!row) {
      return { closed: 0, evaluated: 0, noProposals: 0 };
    }

    let result = {
      closed: 0,
      evaluated: 0,
      noProposals: 0,
    };

    if (
      row.rfpStatus === RFP_STATUS.OPEN &&
      row.submissionDeadline &&
      row.submissionDeadline < today
    ) {
      result = await this.closeOpenRfp(rfpId, now);
    } else if (row.rfpStatus === RFP_STATUS.CLOSED) {
      result = await this.advanceLeftoverClosed(rfpId, now);
    }

    if (result.evaluated > 0) {
      await this.evaluationStart.startForRfp(rfpId);
      await emitProposalSubmissionClosedMails(
        { db: this.db, tenantNotifications: this.tenantNotifications },
        { rfpId },
      );
    }

    await this.scheduledJobs.cancelRfpClose(rfpId);
    return result;
  }

  private async closeOpenRfp(
    id: string,
    now: Date,
  ): Promise<{
    closed: number;
    evaluated: number;
    noProposals: number;
  }> {
    const statuses = await this.proposalStatuses(id);
    const next = closeAfterDeadlineNextStatus(statuses);

    if (next === RFP_STATUS.NO_PROPOSALS_RECEIVED) {
      const updated = await this.db.rfpSubmissions.updateMany({
        where: { id, isActive: true, rfpStatus: RFP_STATUS.OPEN },
        data: { rfpStatus: RFP_STATUS.NO_PROPOSALS_RECEIVED, updatedAt: now },
      });
      if (updated.count === 0) {
        return { closed: 0, evaluated: 0, noProposals: 0 };
      }
      await emitRfpDeadlineMails(
        { db: this.db, tenantNotifications: this.tenantNotifications },
        { kind: 'no_proposals', rfpId: id },
      );
      return {
        closed: updated.count,
        evaluated: 0,
        noProposals: updated.count,
      };
    }

    return this.db.$transaction(async (tx) => {
      const closed = await tx.rfpSubmissions.updateMany({
        where: { id, isActive: true, rfpStatus: RFP_STATUS.OPEN },
        data: { rfpStatus: RFP_STATUS.CLOSED, updatedAt: now },
      });
      if (closed.count === 0) {
        return { closed: 0, evaluated: 0, noProposals: 0 };
      }
      const evaluated = await tx.rfpSubmissions.updateMany({
        where: { id, isActive: true, rfpStatus: RFP_STATUS.CLOSED },
        data: { rfpStatus: RFP_STATUS.UNDER_EVALUATION, updatedAt: now },
      });
      if (evaluated.count > 0) {
        await tx.rfpSubmissions.updateMany({
          where: {
            id,
            isActive: true,
            proposalEvaluationStarted: null,
          },
          data: { proposalEvaluationStarted: RFP_START_SOURCE.SYSTEM },
        });
      }
      return {
        closed: closed.count,
        evaluated: evaluated.count,
        noProposals: 0,
      };
    });
  }

  private async advanceLeftoverClosed(
    id: string,
    now: Date,
  ): Promise<{
    closed: number;
    evaluated: number;
    noProposals: number;
  }> {
    const statuses = await this.proposalStatuses(id);
    const next = closeAfterDeadlineNextStatus(statuses);

    if (next === RFP_STATUS.NO_PROPOSALS_RECEIVED) {
      const updated = await this.db.rfpSubmissions.updateMany({
        where: { id, isActive: true, rfpStatus: RFP_STATUS.CLOSED },
        data: { rfpStatus: RFP_STATUS.NO_PROPOSALS_RECEIVED, updatedAt: now },
      });
      if (updated.count > 0) {
        await emitRfpDeadlineMails(
          { db: this.db, tenantNotifications: this.tenantNotifications },
          { kind: 'no_proposals', rfpId: id },
        );
      }
      return {
        closed: 0,
        evaluated: 0,
        noProposals: updated.count,
      };
    }

    const evaluated = await this.db.rfpSubmissions.updateMany({
      where: { id, isActive: true, rfpStatus: RFP_STATUS.CLOSED },
      data: { rfpStatus: RFP_STATUS.UNDER_EVALUATION, updatedAt: now },
    });
    if (evaluated.count > 0) {
      await this.db.rfpSubmissions.updateMany({
        where: {
          id,
          isActive: true,
          proposalEvaluationStarted: null,
        },
        data: { proposalEvaluationStarted: RFP_START_SOURCE.SYSTEM },
      });
    }
    return {
      closed: 0,
      evaluated: evaluated.count,
      noProposals: 0,
    };
  }

  private async proposalStatuses(
    rfpSubmissionId: string,
  ): Promise<Array<string | null>> {
    const rows = await this.db.proposalSubmissions.findMany({
      where: { rfpSubmissionId, isActive: true },
      select: { status: true },
    });
    return rows.map((row) => row.status);
  }

  /**
   * Requestor early-start (before submission deadline cron).
   * Same OPEN → under_evaluation + ProposalEvaluationStartService path as
   * processOne/closeOpenRfp when proposals exist — without the deadline gate.
   * Cron run()/processOne behavior is unchanged.
   */
  async startEvaluationEarly(rfpId: string): Promise<{
    evaluated: number;
    evaluationWorkflowsStarted: number;
    skippedReason?: string;
  }> {
    const now = new Date();
    const row = await this.db.rfpSubmissions.findFirst({
      where: { id: rfpId, isActive: true },
      select: { id: true, rfpStatus: true },
    });
    if (!row) {
      return {
        evaluated: 0,
        evaluationWorkflowsStarted: 0,
        skippedReason: 'RFP not found',
      };
    }
    if (row.rfpStatus !== RFP_STATUS.OPEN) {
      return {
        evaluated: 0,
        evaluationWorkflowsStarted: 0,
        skippedReason: `RFP status is ${row.rfpStatus}, expected open`,
      };
    }

    const statuses = await this.proposalStatuses(rfpId);
    const next = closeAfterDeadlineNextStatus(statuses);
    if (next === RFP_STATUS.NO_PROPOSALS_RECEIVED) {
      return {
        evaluated: 0,
        evaluationWorkflowsStarted: 0,
        skippedReason: 'no submitted proposals',
      };
    }

    const moved = await this.db.$transaction(async (tx) => {
      const closed = await tx.rfpSubmissions.updateMany({
        where: { id: rfpId, isActive: true, rfpStatus: RFP_STATUS.OPEN },
        data: { rfpStatus: RFP_STATUS.CLOSED, updatedAt: now },
      });
      if (closed.count === 0) return 0;
      const evaluated = await tx.rfpSubmissions.updateMany({
        where: { id: rfpId, isActive: true, rfpStatus: RFP_STATUS.CLOSED },
        data: { rfpStatus: RFP_STATUS.UNDER_EVALUATION, updatedAt: now },
      });
      if (evaluated.count > 0) {
        await tx.rfpSubmissions.updateMany({
          where: {
            id: rfpId,
            isActive: true,
            proposalEvaluationStarted: null,
          },
          data: { proposalEvaluationStarted: RFP_START_SOURCE.MANUAL },
        });
      }
      return evaluated.count;
    });

    if (moved === 0) {
      return {
        evaluated: 0,
        evaluationWorkflowsStarted: 0,
        skippedReason: 'RFP status changed concurrently',
      };
    }

    const started = await this.evaluationStart.startForRfp(rfpId);
    await this.scheduledJobs.cancelRfpClose(rfpId);
    return {
      evaluated: moved,
      evaluationWorkflowsStarted: started.started,
      skippedReason: started.started === 0 ? started.skippedReason : undefined,
    };
  }
}
