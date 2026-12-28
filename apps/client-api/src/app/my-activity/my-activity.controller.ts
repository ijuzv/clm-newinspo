import { Controller, Get, Query } from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { PrismaService } from '@clm/client-database';
import { resolveActorProfileId } from '../user-management/common/actor.js';
import type { MyActivityResponseDto } from './dto/my-activity.dto.js';
import { MyActivityService } from './my-activity.service.js';

/**
 * Recent activity feed for the signed-in user.
 *
 * Global API prefix is `api`, so routes are under `/api/my-activity`.
 */
@Controller('my-activity')
export class MyActivityController {
  constructor(
    private readonly myActivity: MyActivityService,
    private readonly db: PrismaService,
  ) {}

  /**
   * Merged recent activity from vendors, contract submissions, and approvals.
   *
   * @route GET `/api/my-activity?scope=mine|all&limit=50`
   */
  @Get()
  async list(
    @Session() session: UserSession,
    @Query('scope') scopeRaw?: string,
    @Query('limit') limitRaw?: string,
  ): Promise<MyActivityResponseDto> {
    const actorId = await resolveActorProfileId(this.db, session);
    const scope = scopeRaw === 'all' ? 'all' : 'mine';
    const parsed = Number(limitRaw);
    const limit = Number.isFinite(parsed)
      ? Math.min(Math.max(Math.trunc(parsed), 1), 100)
      : 50;
    return this.myActivity.list(actorId, { scope, limit });
  }
}
