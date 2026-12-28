import { Injectable, Logger, Module } from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import { CronModule } from '../../../client-api/src/app/cron/cron.module.js';
import { ScheduledJobsModule } from '../../../client-api/src/app/scheduled-jobs/scheduled-jobs.module.js';
import { SlaAutoApproveJob } from '../../../client-api/src/app/cron/jobs/sla-auto-approve.job.js';
import { SlaEscalateJob } from '../../../client-api/src/app/cron/jobs/sla-escalate.job.js';
import { RfpSlaAutoApproveJob } from '../../../client-api/src/app/cron/jobs/rfp-sla-auto-approve.job.js';
import { RfpSlaEscalateJob } from '../../../client-api/src/app/cron/jobs/rfp-sla-escalate.job.js';
import { ExpireDelegateMappingsJob } from '../../../client-api/src/app/cron/jobs/expire-delegate-mappings.job.js';
import { ExpireContractRepositoryJob } from '../../../client-api/src/app/cron/jobs/expire-contract-repository.job.js';
import { ActivateUpcomingContractRepositoryJob } from '../../../client-api/src/app/cron/jobs/activate-upcoming-contract-repository.job.js';
import { OpenRfpInvitationsJob } from '../../../client-api/src/app/cron/jobs/open-rfp-invitations.job.js';
import { CloseRfpSubmissionsJob } from '../../../client-api/src/app/cron/jobs/close-rfp-submissions.job.js';
import { VendorReminderJob } from '../../../client-api/src/app/cron/jobs/vendor-reminder.job.js';
import {
  SCHEDULED_JOB,
  type ScheduledJobMessage,
} from '../../../client-api/src/app/scheduled-jobs/scheduled-jobs.helpers.js';

@Injectable()
export class ScheduledJobProcessorService {
  private readonly logger = new Logger(ScheduledJobProcessorService.name);

  constructor(
    private readonly slaAutoApprove: SlaAutoApproveJob,
    private readonly slaEscalate: SlaEscalateJob,
    private readonly rfpSlaAutoApprove: RfpSlaAutoApproveJob,
    private readonly rfpSlaEscalate: RfpSlaEscalateJob,
    private readonly expireDelegate: ExpireDelegateMappingsJob,
    private readonly expireContract: ExpireContractRepositoryJob,
    private readonly activateUpcoming: ActivateUpcomingContractRepositoryJob,
    private readonly openRfp: OpenRfpInvitationsJob,
    private readonly closeRfp: CloseRfpSubmissionsJob,
    private readonly vendorReminder: VendorReminderJob,
  ) {}

  async processMessage(raw: string): Promise<void> {
    const message = JSON.parse(raw) as ScheduledJobMessage;
    const expectedSlug = process.env.CLIENT_SLUG?.trim();
    if (expectedSlug && message.clientSlug !== expectedSlug) {
      throw new Error(
        `clientSlug mismatch: expected ${expectedSlug}, got ${message.clientSlug}`,
      );
    }

    switch (message.job) {
      case SCHEDULED_JOB.SLA_AUTO_APPROVE: {
        const did = await this.slaAutoApprove.processOne(message.recordId);
        this.logger.log(
          `sla-auto-approve approvalId=${message.recordId} did=${did}`,
        );
        return;
      }
      case SCHEDULED_JOB.SLA_ESCALATE: {
        const outcome = await this.slaEscalate.processOne(message.recordId);
        this.logger.log(
          `sla-escalate approvalId=${message.recordId} outcome=${outcome}`,
        );
        return;
      }
      case SCHEDULED_JOB.DELEGATE_EXPIRE: {
        const result = await this.expireDelegate.processOne(message.recordId);
        this.logger.log(
          `delegate-expire mappingId=${message.recordId} expired=${result.expired}`,
        );
        return;
      }
      case SCHEDULED_JOB.CONTRACT_EXPIRE: {
        const expired = await this.expireContract.processOne(message.recordId);
        this.logger.log(
          `contract-expire contractId=${message.recordId} expired=${expired}`,
        );
        return;
      }
      case SCHEDULED_JOB.CONTRACT_ACTIVATE: {
        const activated = await this.activateUpcoming.processOne(
          message.recordId,
        );
        this.logger.log(
          `contract-activate contractId=${message.recordId} activated=${activated}`,
        );
        return;
      }
      case SCHEDULED_JOB.RFP_SLA_AUTO_APPROVE: {
        const did = await this.rfpSlaAutoApprove.processOne(message.recordId);
        this.logger.log(
          `rfp-sla-auto-approve approvalId=${message.recordId} did=${did}`,
        );
        return;
      }
      case SCHEDULED_JOB.RFP_SLA_ESCALATE: {
        const outcome = await this.rfpSlaEscalate.processOne(message.recordId);
        this.logger.log(
          `rfp-sla-escalate approvalId=${message.recordId} outcome=${outcome}`,
        );
        return;
      }
      case SCHEDULED_JOB.RFP_OPEN: {
        const result = await this.openRfp.processOne(message.recordId);
        this.logger.log(
          `rfp-open rfpId=${message.recordId} opened=${result.opened}`,
        );
        return;
      }
      case SCHEDULED_JOB.RFP_CLOSE: {
        const result = await this.closeRfp.processOne(message.recordId);
        this.logger.log(
          `rfp-close rfpId=${message.recordId} closed=${result.closed} evaluated=${result.evaluated} noProposals=${result.noProposals}`,
        );
        return;
      }
      case SCHEDULED_JOB.RFP_VENDOR_REMINDER: {
        const result = await this.vendorReminder.processOne(message.recordId);
        this.logger.log(
          `rfp-vendor-reminder rfpId=${message.recordId} reminded=${result.reminded} emails=${result.emailsSent}`,
        );
        return;
      }
      default:
        throw new Error(`Unknown scheduled job: ${String(message.job)}`);
    }
  }
}

@Module({
  imports: [CronModule, ScheduledJobsModule],
  providers: [ScheduledJobProcessorService, PrismaService],
  exports: [ScheduledJobProcessorService],
})
export class WorkerAppModule {}
