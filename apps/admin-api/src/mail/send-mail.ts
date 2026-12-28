import { Logger } from '@nestjs/common';
import {
  renderTenantMail,
  type TenantMailTemplate,
  type TenantMailVars,
} from './render-mail.js';

const log = new Logger('TenantMail');

type SesModule = {
  SESClient: new (cfg: { region: string }) => {
    send: (cmd: unknown) => Promise<unknown>;
  };
  SendEmailCommand: new (input: unknown) => unknown;
};

/**
 * File-based EJS mail. Uses SES when NOTIFICATION_SES_ENABLED=true;
 * otherwise logs the rendered message (local/dev safe).
 */
export async function sendTenantMail(
  to: string | string[],
  template: TenantMailTemplate,
  vars: TenantMailVars,
): Promise<void> {
  const recipients = (Array.isArray(to) ? to : [to])
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  if (recipients.length === 0) return;

  const { subject, html } = renderTenantMail(template, vars);
  const text = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

  if (process.env.NOTIFICATION_SES_ENABLED !== 'true') {
    log.log(
      `[dry-run] ${template} → ${recipients.join(', ')} | ${subject}\n${text.slice(0, 240)}`,
    );
    return;
  }

  try {
    // Optional runtime dep — avoid static module resolution in typecheck.
    const importer = new Function(
      'return import("@aws-sdk/client-ses")',
    ) as () => Promise<SesModule>;
    const { SESClient, SendEmailCommand } = await importer();
    const region =
      process.env.NOTIFICATION_SES_REGION ??
      process.env.AWS_REGION ??
      'ap-southeast-2';
    const stage = process.env.ENV;
    const domain =
      stage && stage !== 'prod' ? `${stage}.sstcloud.app` : 'sstcloud.app';
    const from =
      process.env.NOTIFICATION_FROM_EMAIL ?? `no-reply@${domain}`;
    const client = new SESClient({ region });

    for (const email of recipients) {
      await client.send(
        new SendEmailCommand({
          Source: from,
          Destination: { ToAddresses: [email] },
          Message: {
            Subject: { Data: subject, Charset: 'UTF-8' },
            Body: {
              Html: { Data: html, Charset: 'UTF-8' },
              Text: { Data: text, Charset: 'UTF-8' },
            },
          },
        }),
      );
    }
  } catch (err) {
    log.warn(
      `SES send failed for ${template}: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
}
