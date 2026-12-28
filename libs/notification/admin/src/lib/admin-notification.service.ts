import { Injectable } from '@nestjs/common';
import {
  type EmitNotificationParams,
  type NotificationRef,
  type RecipientInput,
  NotificationChannelType,
  NotificationPriority,
} from '@clm/notification-core';
import { TemplateService } from '@clm/notification-templates';
import { AdminNotificationRepository } from './admin-notification.repository.js';
import {
  ADMIN_DEFAULT_CHANNELS,
  type AdminNotificationType,
  adminTemplateKey,
} from './types/admin-notification-type.js';

export interface AdminEmitParams {
  type: AdminNotificationType;
  recipients: RecipientInput[];
  context?: Record<string, unknown>;
  title?: string;
  body?: string;
  priority?: NotificationPriority;
  idempotencyKey?: string;
  /** When set, send only these channels. */
  channels?: NotificationChannelType[];
}

@Injectable()
export class AdminNotificationService {
  constructor(
    private readonly repository: AdminNotificationRepository,
    private readonly templates: TemplateService,
  ) {}

  async emit(params: AdminEmitParams): Promise<NotificationRef> {
    const templateKey = adminTemplateKey(params.type);
    const rendered = this.templates.resolve(
      templateKey,
      NotificationChannelType.EMAIL,
      params.context ?? {},
    );

    const emitParams: EmitNotificationParams = {
      type: params.type,
      title: params.title ?? rendered.title,
      body: params.body ?? rendered.body,
      recipients: params.recipients,
      context: params.context,
      channels: params.channels?.length
        ? params.channels
        : ADMIN_DEFAULT_CHANNELS[params.type],
      priority: params.priority,
      idempotencyKey: params.idempotencyKey,
      metadata: { templateKey },
    };

    return this.repository.emit(emitParams);
  }
}
