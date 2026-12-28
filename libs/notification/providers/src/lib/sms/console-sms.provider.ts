import type { ProviderResult, SmsMessage, SmsProvider } from '@clm/notification-core';
import { logNotification } from '@clm/notification-core';

export class ConsoleSmsProvider implements SmsProvider {
  async send(message: SmsMessage): Promise<ProviderResult> {
    logNotification('info', 'ConsoleSmsProvider send', { channel: 'sms' });
    console.log('[notification:sms]', JSON.stringify(message));
    return { success: true, externalId: `sms-console-${Date.now()}` };
  }
}
