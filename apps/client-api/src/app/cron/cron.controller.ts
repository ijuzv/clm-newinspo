import { Controller, Post, UseGuards } from '@nestjs/common';
import { AllowAnonymous } from '@thallesp/nestjs-better-auth';
import { CronSecretGuard } from './cron-secret.guard.js';
import {
  ExpireContractRepositoryJob,
  type ExpireContractRepositoryJobResult,
} from './jobs/expire-contract-repository.job.js';
import {
  ActivateUpcomingContractRepositoryJob,
  type ActivateUpcomingJobResult,
} from './jobs/activate-upcoming-contract-repository.job.js';
import {
  ExpireDelegateMappingsJob,
  type ExpireDelegateMappingsJobResult,
} from './jobs/expire-delegate-mappings.job.js';
import {
  SlaAutoApproveJob,
  type SlaAutoApproveJobResult,
} from './jobs/sla-auto-approve.job.js';
import {
  SlaEscalateJob,
  type SlaEscalateJobResult,
} from './jobs/sla-escalate.job.js';
import {
  RfpSlaAutoApproveJob,
  type RfpSlaAutoApproveJobResult,
} from './jobs/rfp-sla-auto-approve.job.js';
import {
  RfpSlaEscalateJob,
  type RfpSlaEscalateJobResult,
} from './jobs/rfp-sla-escalate.job.js';
import {
  OpenRfpInvitationsJob,
  type OpenRfpInvitationsJobResult,
} from './jobs/open-rfp-invitations.job.js';
import {
  CloseRfpSubmissionsJob,
  type CloseRfpSubmissionsJobResult,
} from './jobs/close-rfp-submissions.job.js';
import {
  ManualInviteReminderJob,
  type ManualInviteReminderJobResult,
} from './jobs/manual-invite-reminder.job.js';
import {
  ReconcileTenantCapacityJob,
  type ReconcileTenantCapacityJobResult,
} from './jobs/reconcile-tenant-capacity.job.js';

/**
 * Shared cron entrypoints. Add new jobs as routes under `/api/cron/...`.
 *
 * @route POST `/api/cron/sla-auto-approve`
 * @route POST `/api/cron/sla-escalate`
 * @route POST `/api/cron/delegate-mappings/expire`
 * @route POST `/api/cron/contract-repository/expire`
 * @route POST `/api/cron/contract-repository/activate-upcoming`
 * @route POST `/api/cron/rfp/sla-auto-approve`
 * @route POST `/api/cron/rfp/sla-escalate`
 * @route POST `/api/cron/rfp/open-invitations`
 * @route POST `/api/cron/rfp/close-submissions`
 * @route POST `/api/cron/rfp/manual-invite-reminder`
 * @route POST `/api/cron/tenant-capacity/reconcile`
 *
 * Protect with `x-cron-secret` when `CRON_SECRET` is set.
 */
@AllowAnonymous()
@UseGuards(CronSecretGuard)
@Controller('cron')
export class CronController {
  constructor(
    private readonly slaAutoApproveJob: SlaAutoApproveJob,
    private readonly slaEscalateJob: SlaEscalateJob,
    private readonly rfpSlaAutoApproveJob: RfpSlaAutoApproveJob,
    private readonly rfpSlaEscalateJob: RfpSlaEscalateJob,
    private readonly expireDelegateMappingsJob: ExpireDelegateMappingsJob,
    private readonly expireContractRepositoryJob: ExpireContractRepositoryJob,
    private readonly activateUpcomingJob: ActivateUpcomingContractRepositoryJob,
    private readonly openRfpInvitationsJob: OpenRfpInvitationsJob,
    private readonly closeRfpSubmissionsJob: CloseRfpSubmissionsJob,
    private readonly manualInviteReminderJob: ManualInviteReminderJob,
    private readonly reconcileTenantCapacityJob: ReconcileTenantCapacityJob,
  ) {}

  @Post('sla-auto-approve')
  runSlaAutoApprove(): Promise<SlaAutoApproveJobResult> {
    return this.slaAutoApproveJob.run();
  }

  @Post('sla-escalate')
  runSlaEscalate(): Promise<SlaEscalateJobResult> {
    return this.slaEscalateJob.run();
  }

  @Post('delegate-mappings/expire')
  expireDelegateMappings(): Promise<ExpireDelegateMappingsJobResult> {
    return this.expireDelegateMappingsJob.run();
  }

  @Post('contract-repository/expire')
  expireContractRepository(): Promise<ExpireContractRepositoryJobResult> {
    return this.expireContractRepositoryJob.run();
  }

  @Post('contract-repository/activate-upcoming')
  activateUpcoming(): Promise<ActivateUpcomingJobResult> {
    return this.activateUpcomingJob.run();
  }

  @Post('rfp/sla-auto-approve')
  runRfpSlaAutoApprove(): Promise<RfpSlaAutoApproveJobResult> {
    return this.rfpSlaAutoApproveJob.run();
  }

  @Post('rfp/sla-escalate')
  runRfpSlaEscalate(): Promise<RfpSlaEscalateJobResult> {
    return this.rfpSlaEscalateJob.run();
  }

  @Post('rfp/open-invitations')
  openRfpInvitations(): Promise<OpenRfpInvitationsJobResult> {
    return this.openRfpInvitationsJob.run({ startDateOnOrBefore: true });
  }

  @Post('rfp/close-submissions')
  closeRfpSubmissions(): Promise<CloseRfpSubmissionsJobResult> {
    return this.closeRfpSubmissionsJob.run();
  }

  @Post('rfp/manual-invite-reminder')
  manualInviteReminder(): Promise<ManualInviteReminderJobResult> {
    return this.manualInviteReminderJob.run();
  }

  @Post('tenant-capacity/reconcile')
  reconcileTenantCapacity(): Promise<ReconcileTenantCapacityJobResult> {
    return this.reconcileTenantCapacityJob.run();
  }
}
