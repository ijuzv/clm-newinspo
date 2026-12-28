import { Body, Controller, Post } from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { PrismaService } from '@clm/client-database';
import { resolveActorProfileId } from '../user-management/common/actor.js';
import type { LimitNotifyRequestDto } from './dto/limit-notify-request.dto.js';
import {
  SupportLimitNotifyService,
  type LimitNotifyResult,
} from './support-limit-notify.service.js';

/**
 * Capacity / limit notifications to tenant admins (notify-only).
 *
 * @route POST `/api/support/limit-notify`
 */
@Controller('support')
export class SupportLimitNotifyController {
  constructor(
    private readonly limitNotify: SupportLimitNotifyService,
    private readonly db: PrismaService,
  ) {}

  @Post('limit-notify')
  async notify(
    @Body() body: LimitNotifyRequestDto,
    @Session() session: UserSession,
  ): Promise<LimitNotifyResult> {
    const profileId = await resolveActorProfileId(this.db, session);
    return this.limitNotify.notify(profileId, body);
  }
}
