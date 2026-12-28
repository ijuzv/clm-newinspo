import { Injectable } from '@nestjs/common';
import { AdminPrismaService } from '@clm/admin-database';
import {
  type EmitNotificationParams,
  type NotificationDto,
  type NotificationRef,
  DeliveryStatus,
  NotificationOutboxStatus,
  NotificationPriority,
  NotificationStatus,
  type OutboxEntry,
  logNotification,
  incrementMetric,
} from '@clm/notification-core';
import { randomUUID } from 'node:crypto';
import { shouldRequeueOutbox } from './requeue-outbox.js';

@Injectable()
export class AdminNotificationRepository {
  constructor(private readonly db: AdminPrismaService) {}

  async emit(params: EmitNotificationParams): Promise<NotificationRef> {
    const idempotencyKey =
      params.idempotencyKey ??
      `${params.type}:${randomUUID()}`;

    const existing = await this.db.notificationOutbox.findUnique({
      where: { idempotencyKey },
      include: {
        notification: {
          include: {
            deliveries: { select: { channel: true, status: true } },
          },
        },
      },
    });
    if (existing) {
      const emailDelivered = existing.notification.deliveries.some(
        (delivery) =>
          delivery.channel === 'email' &&
          delivery.status === DeliveryStatus.DELIVERED,
      );
      if (shouldRequeueOutbox(existing.status, emailDelivered)) {
        await this.db.notificationOutbox.update({
          where: { id: existing.id },
          data: {
            status: NotificationOutboxStatus.PENDING,
            attemptCount: 0,
            lastError: null,
            processedAt: null,
          },
        });
        logNotification('info', 'Admin notification requeued', {
          notificationId: existing.notificationId,
          outboxId: existing.id,
          event: params.type,
          workerPlane: 'admin',
        });
      }
      return { id: existing.notificationId, outboxId: existing.id };
    }

    return this.db.$transaction(async (tx) => {
      const notification = await tx.notification.create({
        data: {
          type: params.type,
          title: params.title,
          body: params.body,
          status: NotificationStatus.PENDING,
          priority: params.priority ?? NotificationPriority.NORMAL,
          metadata: JSON.parse(
            JSON.stringify({
              ...(params.metadata ?? {}),
              context: params.context ?? {},
              channels: params.channels,
            }),
          ),
          recipients: {
            create: params.recipients.map((r) => ({
              recipientType: r.type,
              recipientRef: r.ref,
            })),
          },
        },
      });

      const outbox = await tx.notificationOutbox.create({
        data: {
          notificationId: notification.id,
          status: NotificationOutboxStatus.PENDING,
          idempotencyKey,
        },
      });

      logNotification('info', 'Admin notification emitted', {
        notificationId: notification.id,
        outboxId: outbox.id,
        event: params.type,
        workerPlane: 'admin',
      });
      incrementMetric('notificationsEmitted');

      return { id: notification.id, outboxId: outbox.id };
    });
  }

  async listForUser(userId: string, unreadOnly = false): Promise<NotificationDto[]> {
    const rows = await this.db.notification.findMany({
      where: unreadOnly
        ? {
            recipients: { some: { recipientRef: userId, recipientType: 'user' } },
            status: { not: NotificationStatus.DELIVERED },
          }
        : {
            recipients: { some: { recipientRef: userId, recipientType: 'user' } },
          },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });

    return rows.map((row) => ({
      id: row.id,
      type: row.type,
      title: row.title,
      body: row.body,
      status: row.status as NotificationDto['status'],
      priority: row.priority as NotificationDto['priority'],
      metadata: row.metadata as Record<string, unknown>,
      readAt: null,
      createdAt: row.createdAt.toISOString(),
    }));
  }

  async markRead(notificationId: string, userId: string): Promise<void> {
    await this.db.notification.updateMany({
      where: {
        id: notificationId,
        recipients: { some: { recipientRef: userId, recipientType: 'user' } },
      },
      data: { status: NotificationStatus.DELIVERED },
    });
  }

  async claimPendingOutbox(limit: number): Promise<OutboxEntry[]> {
    return this.db.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<
        Array<{
          id: string;
          notificationId: string;
          status: string;
          idempotencyKey: string;
          attemptCount: number;
          lastError: string | null;
          createdAt: Date;
        }>
      >`
        SELECT id, "notificationId", status, "idempotencyKey", "attemptCount", "lastError", "createdAt"
        FROM "NotificationOutbox"
        WHERE status = 'pending'
        ORDER BY "createdAt" ASC
        LIMIT ${limit}
        FOR UPDATE SKIP LOCKED
      `;

      for (const row of rows) {
        await tx.notificationOutbox.update({
          where: { id: row.id },
          data: {
            status: NotificationOutboxStatus.PROCESSING,
            attemptCount: { increment: 1 },
          },
        });
      }

      return rows.map((row) => ({
        id: row.id,
        notificationId: row.notificationId,
        status: row.status as OutboxEntry['status'],
        idempotencyKey: row.idempotencyKey,
        attemptCount: row.attemptCount,
        lastError: row.lastError,
        createdAt: row.createdAt,
      }));
    });
  }

  async updateOutboxStatus(
    outboxId: string,
    status: NotificationOutboxStatus,
    error?: string,
  ): Promise<void> {
    await this.db.notificationOutbox.update({
      where: { id: outboxId },
      data: {
        status,
        lastError: error ?? null,
        processedAt:
          status === NotificationOutboxStatus.PUBLISHED ||
          status === NotificationOutboxStatus.FAILED
            ? new Date()
            : undefined,
      },
    });
  }

  async getNotificationWithRecipients(notificationId: string) {
    return this.db.notification.findUnique({
      where: { id: notificationId },
      include: { recipients: true },
    });
  }

  async createDelivery(
    notificationId: string,
    channel: string,
    resolvedAddress: string,
  ) {
    return this.db.notificationDelivery.create({
      data: { notificationId, channel, resolvedAddress },
    });
  }

  async recordAttempt(
    deliveryId: string,
    attemptNumber: number,
    status: string,
    error?: string,
    durationMs?: number,
  ) {
    return this.db.deliveryAttempt.create({
      data: { deliveryId, attemptNumber, status, error, durationMs },
    });
  }

  async updateDelivery(
    deliveryId: string,
    status: string,
    externalId?: string,
  ) {
    await this.db.notificationDelivery.update({
      where: { id: deliveryId },
      data: { status, externalId },
    });
  }

  async isChannelEnabled(
    userId: string,
    channel: string,
    eventType?: string,
  ): Promise<boolean> {
    const specific = await this.db.notificationPreference.findFirst({
      where: { userId, channel, eventType: eventType ?? undefined },
    });
    if (specific) return specific.enabled;

    const global = await this.db.notificationPreference.findFirst({
      where: { userId, channel, eventType: null },
    });
    return global?.enabled ?? true;
  }

  async upsertPreference(
    userId: string,
    channel: string,
    enabled: boolean,
    eventType?: string,
  ) {
    const existing = await this.db.notificationPreference.findFirst({
      where: { userId, channel, eventType: eventType ?? null },
    });
    if (existing) {
      return this.db.notificationPreference.update({
        where: { id: existing.id },
        data: { enabled },
      });
    }
    return this.db.notificationPreference.create({
      data: { userId, channel, enabled, eventType: eventType ?? null },
    });
  }
}
