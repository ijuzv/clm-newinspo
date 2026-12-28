import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { AdminPrismaService } from '@clm/admin-database';
import { AdminNotificationService } from '@clm/notification-admin';
import { ActorPermissionsService } from '../common/actor-permissions.service.js';
import { NotificationsQueryService } from './notifications-query.service.js';
import {
  adminSendTestTypeCodes,
  assertAdminNotificationAdmin,
  parseSendTestTypes,
  sendAdminNotificationTests,
} from './send-notification-test.js';

@Controller('notifications')
export class NotificationsController {
  constructor(
    private readonly notifications: NotificationsQueryService,
    private readonly adminNotifications: AdminNotificationService,
    private readonly db: AdminPrismaService,
    private readonly actorPermissions: ActorPermissionsService,
  ) {}

  /**
   * Queue template emails to `mail`.
   * `type` is `all`, one code (`admin.tenant.invite`), or a comma-separated list.
   * `data` overrides sample placeholder values.
   */
  @Post('send-test')
  async sendTest(
    @Body()
    body: { mail?: string; type?: string; data?: Record<string, unknown> },
    @Session() session: UserSession,
  ) {
    await assertAdminNotificationAdmin(this.db, this.actorPermissions, session);
    const mail = body.mail?.trim().toLowerCase() ?? '';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) {
      throw new BadRequestException('mail must be an email address');
    }
    if (body.data != null && (typeof body.data !== 'object' || Array.isArray(body.data))) {
      throw new BadRequestException('data must be an object');
    }
    const types = parseSendTestTypes(body.type ?? '', adminSendTestTypeCodes());
    const results = await sendAdminNotificationTests({
      notifications: this.adminNotifications,
      mail,
      types,
      data: body.data,
    });
    return { mail, results };
  }

  @Get()
  async list(
    @Session() session: UserSession,
    @Query('unreadOnly') unreadOnly?: string,
  ) {
    const userId = session.user.id;
    return this.notifications.listForUser(userId, unreadOnly === 'true');
  }

  @Patch(':id/read')
  async markRead(@Param('id') id: string, @Session() session: UserSession) {
    await this.notifications.markRead(id, session.user.id);
    return { ok: true };
  }

  @Get('preferences')
  async getPreferences(@Session() session: UserSession) {
    return this.notifications.getPreferences(session.user.id);
  }

  @Patch('preferences/:channel')
  async updatePreference(
    @Session() session: UserSession,
    @Param('channel') channel: string,
    @Body() body: { enabled: boolean; eventType?: string },
  ) {
    return this.notifications.upsertPreference(
      session.user.id,
      channel,
      body.enabled,
      body.eventType,
    );
  }
}
