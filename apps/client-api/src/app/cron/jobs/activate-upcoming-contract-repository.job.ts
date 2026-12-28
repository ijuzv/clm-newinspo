import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import {
  buildParentCopyFromLinked,
  resolveUpcomingFlag,
} from '../../contract-management/common/contract-copy.js';
import {
  CONTRACT_REPOSITORY_STATUS,
  PENDING_UPCOMING_LINKED,
  isEndDatePast,
  utcTodayDate,
} from '../../contract-management/common/contract-status.js';
import { ScheduledJobsService } from '../../scheduled-jobs/scheduled-jobs.service.js';

export type ActivateUpcomingJobResult = {
  ok: true;
  message: string;
  activated: number;
};

@Injectable()
export class ActivateUpcomingContractRepositoryJob {
  private readonly logger = new Logger(
    ActivateUpcomingContractRepositoryJob.name,
  );

  constructor(
    private readonly db: PrismaService,
    private readonly scheduledJobs: ScheduledJobsService,
  ) {}

  async run(): Promise<ActivateUpcomingJobResult> {
    const linked = await this.db.linkedContractDetails.findMany({
      where: PENDING_UPCOMING_LINKED,
      select: { contractDetailId: true },
      distinct: ['contractDetailId'],
    });

    let activated = 0;
    for (const { contractDetailId } of linked) {
      if (await this.processOne(contractDetailId)) activated += 1;
    }

    const message =
      activated === 0
        ? 'No upcoming contracts to activate.'
        : `Activated ${activated} contract(s).`;
    this.logger.log(message);
    return { ok: true, message, activated };
  }

  /**
   * Activate when the latest upcoming linked start date is today or earlier
   * (UTC). New contracts: flip both rows. Renewal: copy linked → parent,
   * expire the previous live linked, activate the new linked.
   */
  async processOne(contractId: string): Promise<boolean> {
    const today = utcTodayDate();
    const now = new Date();

    const parent = await this.db.contractDetails.findFirst({
      where: {
        id: contractId,
        isActive: true,
        parentContractId: null,
      },
      select: { id: true },
    });
    if (!parent) return false;

    const linked = await this.db.linkedContractDetails.findFirst({
      where: {
        contractDetailId: parent.id,
        ...PENDING_UPCOMING_LINKED,
        contractStartDate: { lte: today },
      },
      orderBy: { createdAt: 'desc' },
    });
    if (!linked) return false;
    if (resolveUpcomingFlag(linked.contractStartDate)) return false;

    const nextStatus = isEndDatePast(linked.contractEndDate)
      ? CONTRACT_REPOSITORY_STATUS.EXPIRED
      : CONTRACT_REPOSITORY_STATUS.ACTIVE;

    await this.db.$transaction(async (tx) => {
      await tx.linkedContractDetails.updateMany({
        where: {
          contractDetailId: parent.id,
          isActive: true,
          status: CONTRACT_REPOSITORY_STATUS.ACTIVE,
          id: { not: linked.id },
        },
        data: {
          status: CONTRACT_REPOSITORY_STATUS.EXPIRED,
          updatedAt: now,
        },
      });

      await tx.linkedContractDetails.update({
        where: { id: linked.id },
        data: { status: nextStatus, updatedAt: now },
      });

      await tx.contractDetails.update({
        where: { id: parent.id },
        data: buildParentCopyFromLinked(linked),
      });
    });

    await this.scheduledJobs.cancelContractActivate(parent.id);
    await this.scheduledJobs.syncContractForId(parent.id);
    return true;
  }
}
