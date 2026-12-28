import {
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { Prisma, PrismaService } from '@clm/client-database';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { ActorPermissionsService } from '../common/actor-permissions.service.js';
import { ApiError } from '../user-management/common/api-error.js';
import { resolveActorProfileId } from '../user-management/common/actor.js';

export type FlushClmDataResult = {
  ok: true;
  message: string;
};

/**
 * Tenant admin ops (flush CLM transactional/config tables, …).
 */
@Injectable()
export class AdminService {
  private readonly logger = new Logger(AdminService.name);

  constructor(
    private readonly db: PrismaService,
    private readonly actorPermissions: ActorPermissionsService,
  ) {}

  /**
   * Calls Flyway `admin.truncate_clm_data()` — forms + workflow tables only.
   * Tenant admin / admin session required.
   */
  async flushClmData(session: UserSession): Promise<FlushClmDataResult> {
    const profileId = await resolveActorProfileId(this.db, session);
    const { isAdmin } =
      await this.actorPermissions.resolveForProfile(profileId);
    if (!isAdmin) {
      throw new ApiError(
        'FORBIDDEN',
        'You do not have permission to flush CLM data.',
      );
    }

    const rows = await this.db.$queryRaw<Array<{ message: string }>>(
      Prisma.sql`SELECT admin.truncate_clm_data() AS message`,
    );
    const message = rows[0]?.message?.trim() || '';

    if (!message || message.startsWith('Failed to truncate')) {
      this.logger.error(`truncate_clm_data failed: ${message || '(empty)'}`);
      throw new InternalServerErrorException(
        message || 'Failed to truncate CLM data.',
      );
    }

    this.logger.warn(`CLM data flushed by profileId=${profileId}: ${message}`);
    return { ok: true, message };
  }
}
