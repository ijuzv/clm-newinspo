import { Injectable } from '@nestjs/common';
import type { ProviderResult, SlackMessage, SlackProvider } from '@clm/notification-core';

/** Dev/test stub — logs instead of POSTing. */
@Injectable()
export class ConsoleSlackProvider implements SlackProvider {
  async send(message: SlackMessage): Promise<ProviderResult> {
    console.log('[ConsoleSlackProvider]', {
      webhookUrlSet: Boolean(message.webhookUrl),
      channel: message.channel,
      text: message.text?.slice(0, 120),
    });
    return { success: true, externalId: `console-slack:${Date.now()}` };
  }
}
