import { Injectable } from '@nestjs/common';
import { AdminNotificationRepository } from '@clm/notification-admin';

@Injectable()
export class NotificationsQueryService {
  constructor(private readonly repository: AdminNotificationRepository) {}

  listForUser(userId: string, unreadOnly?: boolean) {
    return this.repository.listForUser(userId, unreadOnly);
  }

  markRead(notificationId: string, userId: string) {
    return this.repository.markRead(notificationId, userId);
  }

  getPreferences(userId: string) {
    return { userId };
  }

  upsertPreference(
    userId: string,
    channel: string,
    enabled: boolean,
    eventType?: string,
  ) {
    return this.repository.upsertPreference(userId, channel, enabled, eventType);
  }
}
