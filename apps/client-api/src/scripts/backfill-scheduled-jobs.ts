/**
 * One-time backfill: create EventBridge schedules for future-due rows only.
 * Run: SCHEDULER_ENABLED=true npx tsx apps/client-api/src/scripts/backfill-scheduled-jobs.ts
 */
import { PrismaService } from '@clm/client-database';
import { SUBMISSION_APPROVAL_STATUS } from '@clm/workflow';
import { CONTRACT_REPOSITORY_STATUS, PENDING_UPCOMING_LINKED } from '../app/contract-management/common/contract-status.js';
import { ScheduledJobsService } from '../app/scheduled-jobs/scheduled-jobs.service.js';

async function main(): Promise<void> {
  if (process.env.SCHEDULER_ENABLED !== 'true') {
    console.error('Set SCHEDULER_ENABLED=true and AWS scheduler env vars first.');
    process.exit(1);
  }

  const db = new PrismaService();
  const jobs = new ScheduledJobsService(db);
  const now = new Date();
  const today = new Date(`${now.toISOString().slice(0, 10)}T00:00:00.000Z`);

  const slaRows = await db.submissionApprovals.findMany({
    where: {
      isActive: true,
      slaEnabled: true,
      slaExceedsAt: { gt: now },
      approvalStatus: {
        in: [
          SUBMISSION_APPROVAL_STATUS.PENDING,
          SUBMISSION_APPROVAL_STATUS.ESIGN_INITIATED,
        ],
      },
    },
    select: {
      id: true,
      submissionId: true,
      slaEnabled: true,
      slaAutoApproveEnabled: true,
      slaEsclateToManager: true,
      slaEsclateNotificationSent: true,
      esignEnabled: true,
      approvalStatus: true,
      slaExceedsAt: true,
    },
  });

  for (const row of slaRows) {
    if (row.submissionId) {
      await jobs.syncSlaSchedules({ ...row, submissionId: row.submissionId });
    }
  }

  const delegateRows = await db.delegateUserMapping.findMany({
    where: {
      isActive: true,
      delegateType: 'until',
      delegatesTo: { gte: today },
    },
    select: {
      id: true,
      delegateType: true,
      isActive: true,
      delegatesTo: true,
    },
  });

  for (const row of delegateRows) {
    await jobs.syncDelegateExpire(row);
  }

  const contractRows = await db.contractDetails.findMany({
    where: {
      isActive: true,
      status: CONTRACT_REPOSITORY_STATUS.ACTIVE,
      contractEndDate: { gte: today },
      linkedContractDetails: { none: PENDING_UPCOMING_LINKED },
    },
    select: {
      id: true,
      status: true,
      contractEndDate: true,
    },
  });

  for (const row of contractRows) {
    await jobs.syncContractExpire(row);
  }

  const upcomingLinked = await db.linkedContractDetails.findMany({
    where: PENDING_UPCOMING_LINKED,
    select: { contractDetailId: true, contractStartDate: true, createdAt: true },
    orderBy: { createdAt: 'desc' },
  });

  const seen = new Set<string>();
  let activateCount = 0;
  for (const linked of upcomingLinked) {
    if (seen.has(linked.contractDetailId)) continue;
    seen.add(linked.contractDetailId);
    const parent = await db.contractDetails.findFirst({
      where: { id: linked.contractDetailId, isActive: true },
      select: { id: true, isActive: true },
    });
    if (!parent) continue;
    await jobs.syncContractActivate({
      id: parent.id,
      isActive: parent.isActive,
      contractStartDate: linked.contractStartDate,
    });
    activateCount += 1;
  }

  const rfpRows = await db.rfpSubmissions.findMany({
    where: {
      isActive: true,
      rfpStatus: { in: ['published', 'open'] },
    },
    select: {
      id: true,
      isActive: true,
      rfpStatus: true,
      submissionStartDate: true,
      submissionDeadline: true,
    },
  });
  let rfpCount = 0;
  for (const row of rfpRows) {
    await jobs.syncRfpSchedules(row.id);
    rfpCount += 1;
  }

  console.log(
    `Backfill done: sla=${slaRows.length} delegate=${delegateRows.length} contract=${contractRows.length} activate=${activateCount} rfp=${rfpCount}`,
  );
  await db.$disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
