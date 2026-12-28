import type { EmitNotificationParams, NotificationRef } from '../dto/emit-notification.dto.js';
import type { NotificationDto } from '../dto/notification.dto.js';
import type { NotificationOutboxStatus } from '../types/enums.js';

export interface OutboxEntry {
  id: string;
  notificationId: string;
  status: NotificationOutboxStatus;
  idempotencyKey: string;
  attemptCount: number;
  lastError: string | null;
  createdAt: Date;
}

export interface NotificationRepository {
  emit(params: EmitNotificationParams, tx?: unknown): Promise<NotificationRef>;
  listForUser(userId: string, unreadOnly?: boolean): Promise<NotificationDto[]>;
  markRead(notificationId: string, userId: string): Promise<void>;
  claimPendingOutbox(limit: number): Promise<OutboxEntry[]>;
  updateOutboxStatus(
    outboxId: string,
    status: NotificationOutboxStatus,
    error?: string,
  ): Promise<void>;
}
