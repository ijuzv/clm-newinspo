import { Injectable } from '@nestjs/common';
import { TenantNotificationRepository } from '@clm/notification-tenant';

@Injectable()
export class NotificationsQueryService {
  constructor(private readonly repository: TenantNotificationRepository) {}

  listForUser(userId: string, unreadOnly?: boolean) {
    return this.repository.listForUser(userId, unreadOnly);
  }

  markRead(notificationId: string, userId: string) {
    return this.repository.markRead(notificationId, userId);
  }

  upsertPreference(
    userId: string,
    channel: string,
    enabled: boolean,
    eventType?: string,
  ) {
    return this.repository.upsertPreference(userId, channel, enabled, eventType);
  }

  async listPreferences(userId: string) {
    const CHANNELS = ['email', 'in_app', 'slack', 'sms', 'push'] as const;
    const rows = await this.repository.listChannelPreferences(userId);
    const byChannel = new Map(rows.map((r) => [r.channel, r.enabled]));
    return {
      data: CHANNELS.map((channel) => ({
        channel,
        enabled: byChannel.get(channel) ?? true,
      })),
    };
  }
}
