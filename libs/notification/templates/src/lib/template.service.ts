import { Injectable } from '@nestjs/common';
import {
  type RenderedContent,
  NotificationChannelType,
} from '@clm/notification-core';
import { getTemplate } from './template-registry.js';
import { interpolate } from './template-renderer.js';
import { wrapEmailHtml } from './wrap-email-html.js';

@Injectable()
export class TemplateService {
  resolve(
    templateKey: string,
    channel: NotificationChannelType,
    context: Record<string, unknown>,
    locale = 'en',
  ): RenderedContent {
    const def = getTemplate(templateKey);
    if (!def) {
      const title = String(context['title'] ?? templateKey);
      const body = String(context['body'] ?? '');
      if (channel === NotificationChannelType.EMAIL) {
        return {
          subject: String(context['subject'] ?? title),
          title,
          body,
          html: wrapEmailHtml(body, {
            title,
            actionUrl: actionUrlFromContext(context),
            actionLabel: actionLabelFromContext(context),
            hideActionButton: context['hideActionButton'] === true,
            ctaBeforeSignoff: context['ctaBeforeSignoff'] === true,
            skipShellCta: context['skipShellCta'] === true,
          }),
          text: body,
        };
      }
      return { title, body };
    }

    const title = interpolate(def.title, context);
    const body = interpolate(def.body, context);
    const subject = def.subject
      ? interpolate(def.subject, context)
      : title;
    const actionUrl = actionUrlFromContext(context);
    const actionLabel = actionLabelFromContext(context);

    if (channel === NotificationChannelType.EMAIL) {
      return {
        subject,
        title,
        body,
        html: wrapEmailHtml(body, {
          title,
          actionUrl,
          actionLabel,
          hideActionButton: context['hideActionButton'] === true,
          ctaBeforeSignoff: context['ctaBeforeSignoff'] === true,
          skipShellCta: context['skipShellCta'] === true,
        }),
        text: body,
      };
    }

    void locale;
    return { subject, title, body };
  }
}

function actionUrlFromContext(
  context: Record<string, unknown>,
): string | undefined {
  const raw = context['actionUrl'] ?? context['action_link'];
  if (typeof raw !== 'string') return undefined;
  const url = raw.trim();
  return /^https?:\/\//i.test(url) ? url : undefined;
}

function actionLabelFromContext(
  context: Record<string, unknown>,
): string | undefined {
  const raw = context['actionLabel'];
  return typeof raw === 'string' && raw.trim() ? raw.trim() : undefined;
}
