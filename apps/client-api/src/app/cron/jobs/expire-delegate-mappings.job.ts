import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import { clearDelegateRoleIfOrphaned } from '../../common/clear-delegate-role-if-orphaned.js';
import { DelegateNotificationService } from '../../delegate-notifications/delegate-notification.service.js';
import { ScheduledJobsService } from '../../scheduled-jobs/scheduled-jobs.service.js';

export type ExpireDelegateMappingsJobResult = {
  ok: true;
  message: string;
  expiredMappings: number;
  rolesCleared: number;
};

type ExpiredMappingRow = {
  id: string;
  userId: string;
  delegateUserId: string;
};

/**
 * Expire until-type `delegateUserMapping` rows whose `delegatesTo` is before
 * today, then clear orphaned delegate_user role mappings.
 */
@Injectable()
export class ExpireDelegateMappingsJob {
  private readonly logger = new Logger(ExpireDelegateMappingsJob.name);

  constructor(
    private readonly db: PrismaService,
    private readonly delegateNotifications: DelegateNotificationService,
    private readonly scheduledJobs: ScheduledJobsService,
  ) {}

  async run(): Promise<ExpireDelegateMappingsJobResult> {
    const todayIso = new Date().toISOString().slice(0, 10);
    const today = new Date(`${todayIso}T00:00:00.000Z`);

    const candidates = await this.db.delegateUserMapping.findMany({
      where: {
        isActive: true,
        delegateType: 'until',
        delegatesTo: { lt: today },
      },
      select: { id: true },
    });

    let expiredMappings = 0;
    let rolesCleared = 0;

    for (const { id } of candidates) {
      const result = await this.processOne(id);
      if (result.expired) {
        expiredMappings += 1;
        rolesCleared += result.rolesCleared;
      }
    }

    const message =
      expiredMappings === 0
        ? 'No expired delegate mappings.'
        : `Expired ${expiredMappings} mapping(s); cleared ${rolesCleared} role(s).`;

    this.logger.log(message);
    return { ok: true, message, expiredMappings, rolesCleared };
  }

  async processOne(
    mappingId: string,
  ): Promise<{ expired: boolean; rolesCleared: number }> {
    const todayIso = new Date().toISOString().slice(0, 10);
    const today = new Date(`${todayIso}T00:00:00.000Z`);
    const now = new Date();

    const { expired, rolesCleared, expiredRow } =
      await this.db.$transaction(async (tx) => {
        const row = await tx.delegateUserMapping.findFirst({
          where: {
            id: mappingId,
            isActive: true,
            delegateType: 'until',
            delegatesTo: { lt: today },
          },
          select: { id: true, userId: true, delegateUserId: true },
        });
        if (!row) {
          return {
            expired: false,
            rolesCleared: 0,
            expiredRow: null as ExpiredMappingRow | null,
          };
        }

        await tx.delegateUserMapping.update({
          where: { id: row.id },
          data: { isActive: false, updatedAt: now },
        });

        const cleared = await clearDelegateRoleIfOrphaned(tx, {
          delegateUserId: row.delegateUserId,
          now,
        });

        return {
          expired: true,
          rolesCleared: cleared ? 1 : 0,
          expiredRow: row,
        };
      });

    if (expired && expiredRow) {
      await this.delegateNotifications.notifyExpiredBatch(
        [expiredRow],
        todayIso,
      );
      await this.scheduledJobs.cancelDelegateForMappingId(mappingId);
    }

    return { expired, rolesCleared };
  }
}
