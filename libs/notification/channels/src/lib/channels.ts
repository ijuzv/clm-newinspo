import { Inject, Injectable } from '@nestjs/common';
import {
  type ChannelDeliveryJob,
  type EmailProvider,
  type InAppProvider,
  type NotificationChannel,
  NotificationChannelType,
  type ProviderResult,
  type PushProvider,
  type SlackProvider,
  type SmsProvider,
} from '@clm/notification-core';
import {
  EMAIL_PROVIDER,
  IN_APP_PROVIDER,
  PUSH_PROVIDER,
  SLACK_PROVIDER,
  SMS_PROVIDER,
} from '@clm/notification-providers';

@Injectable()
export class EmailChannel implements NotificationChannel {
  readonly channel = NotificationChannelType.EMAIL;

  constructor(
    @Inject(EMAIL_PROVIDER) private readonly provider: EmailProvider,
  ) {}

  async deliver(job: ChannelDeliveryJob): Promise<ProviderResult> {
    const { renderedContent, resolvedAddress, metadata } = job;
    const emailMeta = metadata?.['email'] as Record<string, any> | undefined;

    return this.provider.send({
      to: resolvedAddress,
      subject:
        emailMeta?.['subject'] ??
        renderedContent.subject ??
        renderedContent.title,
      html: renderedContent.html ?? renderedContent.body,
      text: renderedContent.text ?? renderedContent.body,
      from: emailMeta?.['from'],
      cc: emailMeta?.['cc'],
      bcc: emailMeta?.['bcc'],
    });
  }
}

@Injectable()
export class SmsChannel implements NotificationChannel {
  readonly channel = NotificationChannelType.SMS;

  constructor(@Inject(SMS_PROVIDER) private readonly provider: SmsProvider) {}

  async deliver(job: ChannelDeliveryJob): Promise<ProviderResult> {
    return this.provider.send({
      to: job.resolvedAddress,
      body: job.renderedContent.body,
    });
  }
}

@Injectable()
export class PushChannel implements NotificationChannel {
  readonly channel = NotificationChannelType.PUSH;

  constructor(@Inject(PUSH_PROVIDER) private readonly provider: PushProvider) {}

  async deliver(job: ChannelDeliveryJob): Promise<ProviderResult> {
    return this.provider.send({
      token: job.resolvedAddress,
      title: job.renderedContent.title,
      body: job.renderedContent.body,
      data: { notificationId: job.notificationId },
    });
  }
}

@Injectable()
export class InAppChannel implements NotificationChannel {
  readonly channel = NotificationChannelType.IN_APP;

  constructor(
    @Inject(IN_APP_PROVIDER) private readonly provider: InAppProvider,
  ) {}

  async deliver(job: ChannelDeliveryJob): Promise<ProviderResult> {
    return this.provider.deliver({
      userId: job.resolvedAddress,
      notificationId: job.notificationId,
      title: job.renderedContent.title,
      body: job.renderedContent.body,
      metadata: job.metadata,
    });
  }
}

@Injectable()
export class SlackChannel implements NotificationChannel {
  readonly channel = NotificationChannelType.SLACK;

  constructor(
    @Inject(SLACK_PROVIDER) private readonly provider: SlackProvider,
  ) {}

  async deliver(job: ChannelDeliveryJob): Promise<ProviderResult> {
    const slackMeta = job.metadata?.['slack'] as
      | Record<string, unknown>
      | undefined;
    const webhookUrl =
      (typeof slackMeta?.['webhookUrl'] === 'string'
        ? slackMeta['webhookUrl']
        : null) || job.resolvedAddress;

    const title = job.renderedContent.title?.trim();
    const body = job.renderedContent.text ?? job.renderedContent.body ?? '';
    const text = title ? `*${title}*\n${body}` : body;

    return this.provider.send({
      webhookUrl,
      text,
    });
  }
}
