import { Injectable } from '@nestjs/common';
import type { ProviderResult, SlackMessage, SlackProvider } from '@clm/notification-core';

function stripHtml(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .trim();
}

@Injectable()
export class SlackWebhookProvider implements SlackProvider {
  async send(message: SlackMessage): Promise<ProviderResult> {
    const url = message.webhookUrl?.trim();
    if (!url) {
      return { success: false, error: 'Slack webhook URL missing' };
    }

    const text = stripHtml(message.text || '').slice(0, 3900);
    if (!text) {
      return { success: false, error: 'Slack message empty' };
    }

    const body: Record<string, string> = { text };
    // Incoming Webhooks are bound to a channel — do not send `channel` override
    // (Slack often rejects or ignores it and the post fails).

    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        return {
          success: false,
          error: `Slack webhook HTTP ${res.status}: ${errText.slice(0, 200)}`,
        };
      }
      return { success: true, externalId: `slack:${Date.now()}` };
    } catch (err) {
      return {
        success: false,
        error: err instanceof Error ? err.message : 'Slack webhook failed',
      };
    }
  }
}
