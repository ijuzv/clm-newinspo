import { Injectable } from '@nestjs/common';
import {
  type EmitNotificationParams,
  type NotificationRef,
  type RecipientInput,
  NotificationChannelType,
  NotificationPriority,
} from '@clm/notification-core';
import { TemplateService } from '@clm/notification-templates';
import { ConnectorRepository } from './connector.repository.js';
import { TenantNotificationRepository } from './tenant-notification.repository.js';
import {
  TENANT_DEFAULT_CHANNELS,
  type TenantNotificationType,
  tenantTemplateKey,
} from './types/tenant-notification-type.js';

export interface TenantEmitParams {
  type: TenantNotificationType;
  recipients: RecipientInput[];
  context?: Record<string, unknown>;
  title?: string;
  body?: string;
  priority?: NotificationPriority;
  idempotencyKey?: string;
  /** SES CC — stored as metadata.email.cc for the email channel. */
  cc?: string | string[];
  /** When set, send only these channels. Skips the Slack auto-append. */
  channels?: NotificationChannelType[];
}

@Injectable()
export class TenantNotificationService {
  constructor(
    private readonly repository: TenantNotificationRepository,
    private readonly templates: TemplateService,
    private readonly connectors: ConnectorRepository,
  ) {}

  async emit(params: TenantEmitParams): Promise<NotificationRef> {
    const templateKey = tenantTemplateKey(params.type);
    const rendered = this.templates.resolve(
      templateKey,
      NotificationChannelType.EMAIL,
      params.context ?? {},
    );

    const slackConnector = params.channels?.length
      ? null
      : await this.connectors.findDefaultActiveByType('slack');
    const channels = params.channels?.length
      ? params.channels
      : slackChannels(params.type, slackConnector != null);

    const emitParams: EmitNotificationParams = {
      type: params.type,
      title: params.title ?? rendered.title,
      body: params.body ?? rendered.body,
      recipients: params.recipients,
      context: params.context,
      channels,
      priority: params.priority,
      idempotencyKey: params.idempotencyKey,
      metadata: {
        templateKey,
        ...(slackConnector
          ? {
              slack: {
                connectorId: slackConnector.id,
                connectorType: 'slack',
              },
            }
          : {}),
        ...(params.cc
          ? {
              email: {
                cc: Array.isArray(params.cc) ? params.cc : [params.cc],
              },
            }
          : {}),
      },
    };

    return this.repository.emit(emitParams);
  }
}

function slackChannels(
  type: TenantNotificationType,
  hasSlack: boolean,
): NotificationChannelType[] {
  const baseChannels = [...TENANT_DEFAULT_CHANNELS[type]];
  if (!hasSlack) {
    return baseChannels.filter((c) => c !== NotificationChannelType.SLACK);
  }
  return baseChannels.includes(NotificationChannelType.SLACK)
    ? baseChannels
    : [...baseChannels, NotificationChannelType.SLACK];
}
