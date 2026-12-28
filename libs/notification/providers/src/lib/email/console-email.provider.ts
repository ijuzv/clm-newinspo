import type { EmailMessage, EmailProvider, ProviderResult } from '@clm/notification-core';
import { logNotification } from '@clm/notification-core';

export class ConsoleEmailProvider implements EmailProvider {
  async send(message: EmailMessage): Promise<ProviderResult> {
    logNotification('info', 'ConsoleEmailProvider send', {
      channel: 'email',
      event: message.subject,
    });
    console.log('[notification:email]', JSON.stringify(message, null, 2));
    return { success: true, externalId: `console-${Date.now()}` };
  }
}
