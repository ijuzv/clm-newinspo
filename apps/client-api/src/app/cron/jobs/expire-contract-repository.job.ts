import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import { CONTRACT_REPOSITORY_STATUS, PENDING_UPCOMING_LINKED } from '../../contract-management/common/contract-status.js';
import { ScheduledJobsService } from '../../scheduled-jobs/scheduled-jobs.service.js';

export type ExpireContractRepositoryJobResult = {
  ok: true;
  message: string;
  expired: number;
};

@Injectable()
export class ExpireContractRepositoryJob {
  private readonly logger = new Logger(ExpireContractRepositoryJob.name);

  constructor(
    private readonly db: PrismaService,
    private readonly scheduledJobs: ScheduledJobsService,
  ) {}

  async run(): Promise<ExpireContractRepositoryJobResult> {
    const todayIso = new Date().toISOString().slice(0, 10);
    const today = new Date(`${todayIso}T00:00:00.000Z`);

    const candidates = await this.db.contractDetails.findMany({
      where: {
        isActive: true,
        status: CONTRACT_REPOSITORY_STATUS.ACTIVE,
        contractEndDate: { lt: today },
        linkedContractDetails: { none: PENDING_UPCOMING_LINKED },
      },
      select: { id: true },
    });

    let expired = 0;
    for (const { id } of candidates) {
      if (await this.processOne(id)) expired += 1;
    }

    const message =
      expired === 0
        ? 'No contracts to expire.'
        : `Expired ${expired} contract(s).`;
    this.logger.log(message);

    return { ok: true, message, expired };
  }

  async processOne(contractId: string): Promise<boolean> {
    const todayIso = new Date().toISOString().slice(0, 10);
    const today = new Date(`${todayIso}T00:00:00.000Z`);
    const now = new Date();

    const result = await this.db.contractDetails.updateMany({
      where: {
        id: contractId,
        isActive: true,
        status: CONTRACT_REPOSITORY_STATUS.ACTIVE,
        contractEndDate: { lt: today },
        linkedContractDetails: { none: PENDING_UPCOMING_LINKED },
      },
      data: {
        status: CONTRACT_REPOSITORY_STATUS.EXPIRED,
        updatedAt: now,
      },
    });

    if (result.count > 0) {
      await this.scheduledJobs.cancelContractForId(contractId);
      return true;
    }
    return false;
  }
}
