import type {
  EmailMessage,
  EmailProvider,
  ProviderResult,
} from '@clm/notification-core';
import { logNotification } from '@clm/notification-core';
import { SESClient, SendEmailCommand } from '@aws-sdk/client-ses';
import { formatSesSource } from './ses-from.js';

export class SesEmailProvider implements EmailProvider {
  private client: SESClient;
  private region: string;

  constructor() {
    this.region =
      process.env.NOTIFICATION_SES_REGION ??
      process.env.AWS_REGION ??
      'ap-southeast-2';
    this.client = new SESClient({ region: this.region });
  }

  async send(message: EmailMessage): Promise<ProviderResult> {
    logNotification(
      'info',
      `SesEmailProvider send email (region=${this.region})`,
      {
        channel: 'email',
        event: message.subject,
      },
    );

    if (process.env.NOTIFICATION_SES_ENABLED !== 'true') {
      logNotification(
        'info',
        `SES dry-run (NOTIFICATION_SES_ENABLED!=true, region=${this.region})`,
        {
          channel: 'email',
          event: message.subject,
        },
      );
      return {
        success: true,
        externalId: `dry-run-${Date.now()}`,
      };
    }

    try {
      const { source, replyTo } = formatSesSource(message.from);
      const command = new SendEmailCommand({
        Source: source,
        ReplyToAddresses: [replyTo],
        Destination: {
          ToAddresses: [message.to],
          CcAddresses: message.cc
            ? Array.isArray(message.cc)
              ? message.cc
              : [message.cc]
            : undefined,
          BccAddresses: message.bcc
            ? Array.isArray(message.bcc)
              ? message.bcc
              : [message.bcc]
            : undefined,
        },
        Message: {
          Subject: {
            Data: message.subject,
            Charset: 'UTF-8',
          },
          Body: {
            ...(message.html
              ? {
                  Html: {
                    Data: message.html,
                    Charset: 'UTF-8',
                  },
                }
              : {}),
            ...(message.text
              ? {
                  Text: {
                    Data: message.text,
                    Charset: 'UTF-8',
                  },
                }
              : {}),
          },
        },
      });

      const response = await this.client.send(command);
      return {
        success: true,
        externalId: response.MessageId,
      };
    } catch (err: any) {
      logNotification('error', `SesEmailProvider send failed: ${err.message}`, {
        channel: 'email',
        event: message.subject,
      });
      return {
        success: false,
        error: err.message,
      };
    }
  }
}
