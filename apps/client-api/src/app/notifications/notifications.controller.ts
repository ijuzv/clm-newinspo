import {
  BadRequestException,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Body,
  Query,
} from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { NotificationsQueryService } from './notifications-query.service.js';
import {
  TenantNotificationService,
  TenantNotificationType,
} from '@clm/notification-tenant';
import { PrismaService } from '@clm/client-database';
import { RecipientType } from '@clm/notification-core';
import { ActorPermissionsService } from '../common/actor-permissions.service.js';
import {
  assertClientNotificationAdmin,
  clientSendTestTypeCodes,
  parseSendTestTypes,
  sendClientNotificationTests,
} from './send-notification-test.js';

export interface TestEmailRequest {
  to: string | string[];
  body: string;
  from?: string;
  cc?: string | string[];
  subject?: string;
}

@Controller('notifications')
export class NotificationsController {
  constructor(
    private readonly notifications: NotificationsQueryService,
    private readonly tenantNotifications: TenantNotificationService,
    private readonly db: PrismaService,
    private readonly actorPermissions: ActorPermissionsService,
  ) {}

  @Get()
  async list(
    @Session() session: UserSession,
    @Query('unreadOnly') unreadOnly?: string,
  ) {
    return this.notifications.listForUser(
      session.user.id,
      unreadOnly === 'true',
    );
  }

  @Get('preferences')
  async listPreferences(@Session() session: UserSession) {
    return this.notifications.listPreferences(session.user.id);
  }

  @Patch(':id/read')
  async markRead(@Param('id') id: string, @Session() session: UserSession) {
    await this.notifications.markRead(id, session.user.id);
    return { ok: true };
  }

  @Patch('preferences/:channel')
  async updatePreference(
    @Session() session: UserSession,
    @Param('channel') channel: string,
    @Body() body: { enabled: boolean; eventType?: string },
  ) {
    // Channel-level only — ignore eventType from clients for this product path
    return this.notifications.upsertPreference(
      session.user.id,
      channel,
      body.enabled,
      undefined,
    );
  }

  @Post('test-invite')
  async testInvite(
    @Body() body: { email: string },
    @Session() session: UserSession,
  ) {
    return this.tenantNotifications.emit({
      type: TenantNotificationType.USER_INVITED,
      recipients: [{ type: RecipientType.EMAIL, ref: body.email }],
      context: { invitedBy: session.user.email },
      idempotencyKey: `user.invited:${body.email}`,
    });
  }

  /**
   * Sample ad-hoc email: emit via notification-tenant (outbox).
   * Returns { id, outboxId }; worker delivers asynchronously.
   */
  /**
   * Queue template emails to `mail`.
   * `type` is `all`, one code, or a comma-separated list.
   * `data` overrides sample placeholder values.
   */
  @Post('send-test')
  async sendTest(
    @Body()
    body: { mail?: string; type?: string; data?: Record<string, unknown> },
    @Session() session: UserSession,
  ) {
    await assertClientNotificationAdmin(
      this.db,
      this.actorPermissions,
      session,
    );
    const mail = body.mail?.trim().toLowerCase() ?? '';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) {
      throw new BadRequestException('mail must be an email address');
    }
    if (body.data != null && (typeof body.data !== 'object' || Array.isArray(body.data))) {
      throw new BadRequestException('data must be an object');
    }
    const types = parseSendTestTypes(body.type ?? '', clientSendTestTypeCodes());
    const results = await sendClientNotificationTests({
      db: this.db,
      tenantNotifications: this.tenantNotifications,
      mail,
      types,
      data: body.data,
    });
    return { mail, results };
  }

  @Post('test-email')
  async testEmail(
    @Body() body: TestEmailRequest,
    @Session() session: UserSession,
  ) {
    const toList = normalizeEmails(body.to);
    if (toList.length === 0) {
      throw new BadRequestException('to is required');
    }
    if (!body.body?.trim()) {
      throw new BadRequestException('body is required');
    }

    const ccList = normalizeEmails(body.cc);
    const subject = body.subject?.trim() || 'Test email';

    return this.tenantNotifications.emit({
      type: TenantNotificationType.EMAIL_TEST,
      recipients: toList.map((email) => ({
        type: RecipientType.EMAIL,
        ref: email,
      })),
      title: subject,
      body: body.body,
      context: {
        subject,
        body: body.body,
        from: body.from?.trim() || undefined,
        cc: ccList.length > 0 ? ccList : undefined,
        requestedBy: session.user.email,
      },
      idempotencyKey: `email.test:${toList.sort().join(',')}:${Date.now()}`,
    });
  }
}

function normalizeEmails(value?: string | string[]): string[] {
  if (value == null) return [];
  const list = Array.isArray(value) ? value : [value];
  return [...new Set(list.map((v) => v.trim()).filter((v) => v.length > 0))];
}
