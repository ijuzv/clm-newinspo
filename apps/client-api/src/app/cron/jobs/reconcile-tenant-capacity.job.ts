import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import { sumSubmissionsPrefixBytes } from '../../tenant-capacity/sum-submissions-prefix-bytes.js';

export type ReconcileTenantCapacityJobResult = {
  ok: true;
  message: string;
  usedUserSeats: number;
  usedBlobStorageBytes: string;
  storageSource: 's3' | 'unchanged';
};

/**
 * Recompute tenant usage caches.
 * - Seats: COUNT active internal userProfiles (unchanged).
 * - Storage: sum S3 `{CLIENT_SLUG}/Submissions/` object sizes (not fileAttachments).
 */
@Injectable()
export class ReconcileTenantCapacityJob {
  private readonly logger = new Logger(ReconcileTenantCapacityJob.name);

  constructor(private readonly db: PrismaService) {}

  async run(): Promise<ReconcileTenantCapacityJobResult> {
    const usedUserSeats = await this.db.userProfile.count({
      where: {
        isActive: true,
        userAccountType: 'internal',
      },
    });

    const tenant = await this.db.tenant.findFirst({
      orderBy: { createdAt: 'asc' },
      select: { id: true, usedBlobStorageBytes: true },
    });

    if (!tenant) {
      const message = 'No tenant row; capacity reconcile skipped.';
      this.logger.warn(message);
      return {
        ok: true,
        message,
        usedUserSeats,
        usedBlobStorageBytes: '0',
        storageSource: 'unchanged',
      };
    }

    let usedBlobStorageBytes = tenant.usedBlobStorageBytes;
    let storageSource: 's3' | 'unchanged' = 'unchanged';

    try {
      usedBlobStorageBytes = await sumSubmissionsPrefixBytes();
      storageSource = 's3';
    } catch (err) {
      // Seats still update; leave storage cache as-is if S3 is unavailable.
      this.logger.error(
        'S3 Submissions prefix sum failed; usedBlobStorageBytes left unchanged',
        err instanceof Error ? err.stack : String(err),
      );
    }

    await this.db.tenant.update({
      where: { id: tenant.id },
      data: {
        usedUserSeats,
        ...(storageSource === 's3' ? { usedBlobStorageBytes } : {}),
      },
    });

    const message = `Reconciled capacity: seats=${usedUserSeats}, bytes=${usedBlobStorageBytes.toString()} (storage=${storageSource})`;
    this.logger.log(message);
    return {
      ok: true,
      message,
      usedUserSeats,
      usedBlobStorageBytes: usedBlobStorageBytes.toString(),
      storageSource,
    };
  }
}
