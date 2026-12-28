import { Injectable } from '@nestjs/common';
import {
  type ChannelDeliveryJob,
  type NotificationChannel,
  NotificationChannelType,
  type ProviderResult,
} from '@clm/notification-core';
import {
  EmailChannel,
  InAppChannel,
  PushChannel,
  SlackChannel,
  SmsChannel,
} from './channels.js';

@Injectable()
export class ChannelRegistry {
  private readonly channels: Map<NotificationChannelType, NotificationChannel>;

  constructor(
    email: EmailChannel,
    sms: SmsChannel,
    push: PushChannel,
    inApp: InAppChannel,
    slack: SlackChannel,
  ) {
    this.channels = new Map<NotificationChannelType, NotificationChannel>([
      [NotificationChannelType.EMAIL, email],
      [NotificationChannelType.SMS, sms],
      [NotificationChannelType.PUSH, push],
      [NotificationChannelType.IN_APP, inApp],
      [NotificationChannelType.SLACK, slack],
    ]);
  }

  get(channel: NotificationChannelType): NotificationChannel | undefined {
    return this.channels.get(channel);
  }

  async deliver(job: ChannelDeliveryJob): Promise<ProviderResult> {
    const channel = this.get(job.channel);
    if (!channel) {
      return { success: false, error: `Unknown channel: ${job.channel}` };
    }
    return channel.deliver(job);
  }
}
