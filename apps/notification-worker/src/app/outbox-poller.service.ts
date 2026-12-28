import { Injectable } from '@nestjs/common';
import { NotificationOutboxStatus, logNotification, setMetric, emitMetricsLog } from '@clm/notification-core';
import { AdminNotificationRepository } from '@clm/notification-admin';
import { TenantNotificationRepository } from '@clm/notification-tenant';
import { DeliveryProcessorService } from './delivery-processor.service.js';

const MAX_OUTBOX_ATTEMPTS = Number(process.env.NOTIFICATION_MAX_RETRIES ?? 5);

@Injectable()
export class OutboxPollerService {
  constructor(
    private readonly adminRepo: AdminNotificationRepository,
    private readonly tenantRepo: TenantNotificationRepository,
    private readonly processor: DeliveryProcessorService,
  ) {}

  private get repository() {
    return process.env.WORKER_PLANE === 'admin'
      ? this.adminRepo
      : this.tenantRepo;
  }

  async poll(batchSize = 50) {
    const entries = await this.repository.claimPendingOutbox(batchSize);
    setMetric('outboxBacklog', entries.length);
    logNotification('info', 'Outbox poll started', {
      workerPlane: process.env.WORKER_PLANE === 'admin' ? 'admin' : 'tenant',
      clientSlug: process.env.CLIENT_SLUG,
      event: `batch:${entries.length}`,
    });

    for (const entry of entries) {
      if (entry.attemptCount > MAX_OUTBOX_ATTEMPTS) {
        await this.repository.updateOutboxStatus(
          entry.id,
          NotificationOutboxStatus.FAILED,
          'Max outbox attempts exceeded',
        );
        continue;
      }

      try {
        await this.processor.processOutboxEntry(
          entry.id,
          entry.notificationId,
        );
      } catch (error) {
        const message =
          error instanceof Error ? error.message : 'Unknown processing error';
        await this.repository.updateOutboxStatus(
          entry.id,
          NotificationOutboxStatus.PENDING,
          message,
        );
        logNotification('error', 'Outbox processing failed', {
          outboxId: entry.id,
          notificationId: entry.notificationId,
          workerPlane:
            process.env.WORKER_PLANE === 'admin' ? 'admin' : 'tenant',
        });
      }
    }

    emitMetricsLog();
    return { processed: entries.length };
  }
}
