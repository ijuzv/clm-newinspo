import { Module } from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import { DelegateNotificationsModule } from '../delegate-notifications/delegate-notifications.module.js';
import { AppEsignModule } from '../esign/esign-app.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { ProposalEvaluationModule } from '../proposal-evaluation/proposal-evaluation.module.js';
import { ScheduledJobsModule } from '../scheduled-jobs/scheduled-jobs.module.js';
import { CronController } from './cron.controller.js';
import { CronSecretGuard } from './cron-secret.guard.js';
import { ExpireDelegateMappingsJob } from './jobs/expire-delegate-mappings.job.js';
import { ExpireContractRepositoryJob } from './jobs/expire-contract-repository.job.js';
import { ActivateUpcomingContractRepositoryJob } from './jobs/activate-upcoming-contract-repository.job.js';
import { SlaAutoApproveJob } from './jobs/sla-auto-approve.job.js';
import { SlaEscalateJob } from './jobs/sla-escalate.job.js';
import { RfpSlaAutoApproveJob } from './jobs/rfp-sla-auto-approve.job.js';
import { RfpSlaEscalateJob } from './jobs/rfp-sla-escalate.job.js';
import { OpenRfpInvitationsJob } from './jobs/open-rfp-invitations.job.js';
import { CloseRfpSubmissionsJob } from './jobs/close-rfp-submissions.job.js';
import { VendorReminderJob } from './jobs/vendor-reminder.job.js';
import { ManualInviteReminderJob } from './jobs/manual-invite-reminder.job.js';
import { ReconcileTenantCapacityJob } from './jobs/reconcile-tenant-capacity.job.js';
import { DocumentsModule } from '../documents/documents.module.js';
import { RfpScheduleSync } from '../rfp/rfp-schedule-sync.js';

/**
 * Shared cron module — SLA auto-approve / escalate + delegate mapping expiry + RFP crons.
 */
@Module({
  imports: [
    DelegateNotificationsModule,
    NotificationsModule,
    ScheduledJobsModule,
    ProposalEvaluationModule,
    AppEsignModule,
    DocumentsModule,
  ],
  controllers: [CronController],
  providers: [
    PrismaService,
    CronSecretGuard,
    SlaAutoApproveJob,
    SlaEscalateJob,
    RfpSlaAutoApproveJob,
    RfpSlaEscalateJob,
    ExpireDelegateMappingsJob,
    ExpireContractRepositoryJob,
    ActivateUpcomingContractRepositoryJob,
    OpenRfpInvitationsJob,
    CloseRfpSubmissionsJob,
    VendorReminderJob,
    ManualInviteReminderJob,
    ReconcileTenantCapacityJob,
    RfpScheduleSync,
  ],
  exports: [
    SlaAutoApproveJob,
    SlaEscalateJob,
    RfpSlaAutoApproveJob,
    RfpSlaEscalateJob,
    ExpireDelegateMappingsJob,
    ExpireContractRepositoryJob,
    ActivateUpcomingContractRepositoryJob,
    OpenRfpInvitationsJob,
    CloseRfpSubmissionsJob,
    VendorReminderJob,
    ManualInviteReminderJob,
    ReconcileTenantCapacityJob,
    RfpScheduleSync,
  ],
})
export class CronModule {}
