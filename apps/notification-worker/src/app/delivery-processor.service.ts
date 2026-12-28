import { Injectable } from '@nestjs/common';
import { ChannelRegistry } from '@clm/notification-channels';
import { TemplateService, wrapEmailHtml } from '@clm/notification-templates';
import {
  DeliveryAttemptStatus,
  DeliveryStatus,
  NotificationChannelType,
  NotificationOutboxStatus,
  type RecipientInput,
  logNotification,
  incrementMetric,
  emitMetricsLog,
} from '@clm/notification-core';
import { AdminNotificationRepository } from '@clm/notification-admin';
import {
  ConnectorRepository,
  TenantNotificationRepository,
} from '@clm/notification-tenant';
import { RecipientResolverService } from './recipient-resolver.service.js';

type WorkerRepository =
  | AdminNotificationRepository
  | TenantNotificationRepository;

@Injectable()
export class DeliveryProcessorService {
  constructor(
    private readonly channels: ChannelRegistry,
    private readonly templates: TemplateService,
    private readonly resolver: RecipientResolverService,
    private readonly adminRepo: AdminNotificationRepository,
    private readonly tenantRepo: TenantNotificationRepository,
    private readonly connectors: ConnectorRepository,
  ) {}

  private get repository(): WorkerRepository {
    return process.env.WORKER_PLANE === 'admin'
      ? this.adminRepo
      : this.tenantRepo;
  }

  async processOutboxEntry(outboxId: string, notificationId: string) {
    const repo = this.repository;
    const notification =
      await repo.getNotificationWithRecipients(notificationId);
    if (!notification) {
      await repo.updateOutboxStatus(
        outboxId,
        NotificationOutboxStatus.FAILED,
        'Notification not found',
      );
      return;
    }

    const metadata = {
      ...(notification.metadata as Record<string, unknown>),
    };
    const templateKey = String(metadata['templateKey'] ?? notification.type);
    const channels = (metadata['channels'] as NotificationChannelType[]) ?? [
      NotificationChannelType.EMAIL,
      NotificationChannelType.IN_APP,
    ];
    const emailRequested = channels.includes(NotificationChannelType.EMAIL);
    let emailAttempts = 0;

    const resolved = await this.resolver.resolve(
      notification.recipients.map((r) => ({
        type: r.recipientType as RecipientInput['type'],
        ref: r.recipientRef,
      })),
    );

    // Slack is org-level — still run once even when there are no email/user recipients.
    const recipients =
      resolved.length > 0 ? resolved : [{ email: undefined, userId: undefined }];

    let failures = 0;
    let attempts = 0;
    let slackDone = false;

    for (const recipient of recipients) {
      for (const channel of channels) {
        const isSlack = String(channel) === 'slack';
        if (isSlack && slackDone) continue;

        if (
          !isSlack &&
          recipient.userId &&
          !(await repo.isChannelEnabled(
            recipient.userId,
            channel,
            notification.type,
          ))
        ) {
          continue;
        }

        const deliveryMeta = { ...metadata };
        let address: string | undefined;
        let slackError: string | undefined;

        if (isSlack) {
          slackDone = true;
          if (process.env.WORKER_PLANE === 'admin') {
            slackError = 'Slack not supported on admin plane';
          } else {
            try {
              const slackMeta = metadata['slack'] as
                | Record<string, unknown>
                | undefined;
              const connectorId =
                typeof slackMeta?.['connectorId'] === 'string'
                  ? slackMeta['connectorId']
                  : null;

              let config: Record<string, unknown> | null = null;
              if (connectorId) {
                config = await this.connectors.getDecryptedConfig(connectorId);
              }
              if (!config) {
                const fallback =
                  await this.connectors.findDefaultActiveByType('slack');
                if (fallback) {
                  config = await this.connectors.getDecryptedConfig(fallback.id);
                }
              }

              const raw =
                typeof config?.['webhookUrl'] === 'string'
                  ? config['webhookUrl'].trim()
                  : '';
              if (!raw) {
                slackError = 'No active Slack connector / webhook URL';
              } else if (raw.startsWith('enc:v1:')) {
                slackError =
                  'Slack webhook still encrypted — re-save the connector webhook URL as plaintext';
              } else if (!/^https:\/\//i.test(raw)) {
                slackError = 'Slack webhook URL must be an https URL';
              } else {
                address = raw;
                deliveryMeta['slack'] = {
                  ...((slackMeta as Record<string, unknown>) ?? {}),
                  webhookUrl: raw,
                };
              }
            } catch (err) {
              slackError =
                err instanceof Error
                  ? `Slack connector resolve failed: ${err.message}`
                  : 'Slack connector resolve failed';
            }
          }

          if (!address) {
            attempts++;
            failures++;
            const delivery = await repo.createDelivery(
              notificationId,
              'slack',
              'slack:unresolved',
            );
            await repo.recordAttempt(
              delivery.id,
              1,
              DeliveryAttemptStatus.FAILED,
              slackError ?? 'Slack webhook unresolved',
              0,
            );
            await repo.updateDelivery(
              delivery.id,
              DeliveryStatus.FAILED,
              undefined,
            );
            incrementMetric('deliveriesFailed');
            logNotification(
              'error',
              'Slack delivery failed — missing connector',
              {
                notificationId,
                outboxId,
                deliveryId: delivery.id,
                channel: 'slack',
              },
            );
            continue;
          }
        } else {
          address =
            channel === 'email'
              ? recipient.email
              : channel === 'sms'
                ? recipient.phone
                : channel === 'push'
                  ? recipient.pushToken
                  : recipient.userId;
        }

        if (!address) continue;

        attempts++;
        if (channel === NotificationChannelType.EMAIL) emailAttempts++;
        const context =
          (metadata['context'] as Record<string, unknown> | undefined) ?? {};
        const rendered = this.templates.resolve(
          templateKey,
          channel as NotificationChannelType,
          context,
        );

        if (notification.body?.trim()) {
          rendered.body = notification.body;
          rendered.text = notification.body;
          if (channel === 'email') {
            const actionUrl =
              typeof context['actionUrl'] === 'string'
                ? context['actionUrl']
                : typeof context['action_link'] === 'string'
                  ? context['action_link']
                  : undefined;
            const actionLabel =
              typeof context['actionLabel'] === 'string'
                ? context['actionLabel']
                : undefined;
            rendered.html = wrapEmailHtml(notification.body, {
              title: notification.title ?? rendered.title,
              actionUrl,
              actionLabel,
              hideActionButton: context['hideActionButton'] === true,
              ctaBeforeSignoff: context['ctaBeforeSignoff'] === true,
              skipShellCta: context['skipShellCta'] === true,
            });
          } else if (isSlack) {
            rendered.text = notification.body;
            rendered.html = undefined;
          } else {
            rendered.html = notification.body;
          }
        }
        if (notification.title?.trim()) {
          rendered.title = notification.title;
        }

        const delivery = await repo.createDelivery(
          notificationId,
          channel,
          isSlack ? 'slack:webhook' : address,
        );

        const started = Date.now();
        await repo.recordAttempt(
          delivery.id,
          1,
          DeliveryAttemptStatus.ATTEMPTING,
        );

        const result = await this.channels.deliver({
          notificationId,
          channel: channel as NotificationChannelType,
          resolvedAddress: address,
          renderedContent: rendered,
          metadata: deliveryMeta,
        });

        const durationMs = Date.now() - started;

        await repo.recordAttempt(
          delivery.id,
          1,
          result.success
            ? DeliveryAttemptStatus.SUCCEEDED
            : DeliveryAttemptStatus.FAILED,
          result.error,
          durationMs,
        );

        await repo.updateDelivery(
          delivery.id,
          result.success ? DeliveryStatus.DELIVERED : DeliveryStatus.FAILED,
          result.externalId,
        );

        if (!result.success) failures++;
        else incrementMetric('deliveriesSucceeded');
        if (!result.success) incrementMetric('deliveriesFailed');

        logNotification(
          result.success ? 'info' : 'error',
          'Delivery attempt completed',
          {
            notificationId,
            outboxId,
            deliveryId: delivery.id,
            channel,
            workerPlane:
              process.env.WORKER_PLANE === 'admin' ? 'admin' : 'tenant',
            clientSlug: process.env.CLIENT_SLUG,
          },
        );
      }
    }

    const emailMissed = emailRequested && emailAttempts === 0;
    await repo.updateOutboxStatus(
      outboxId,
      emailMissed || (attempts > 0 && failures === attempts)
        ? NotificationOutboxStatus.FAILED
        : NotificationOutboxStatus.PUBLISHED,
      emailMissed
        ? 'Email channel requested but no email attempt was made'
        : failures > 0
          ? `${failures} delivery failures`
          : undefined,
    );
    emitMetricsLog();
  }
}
