import { RecipientType } from '@clm/notification-core';
import { TenantNotificationService, TenantNotificationType } from '@clm/notification-tenant';
import type { PrismaService } from '@clm/client-database';
import type { DelegateNotificationTemplateCode } from '../workflow-notifications/template-codes.js';
import {
  loadAutomaticNotificationTemplate,
  renderNotificationTemplate,
} from '../workflow-notifications/load-automatic-template.js';
import { applyNotificationActionLabel } from '../workflow-notifications/notification-action-labels.js';
import { uniqueEmails } from '../workflow-notifications/resolve-recipient-emails.js';

export type EmitDelegateNotificationInput = {
  templateCode: DelegateNotificationTemplateCode;
  recipientEmails: string[];
  context: Record<string, unknown>;
  idempotencyKey: string;
};

/**
 * Loads DB template by code only — skips when type/template missing (no in-code fallback).
 */
export async function emitDelegateNotification(
  deps: {
    db: PrismaService;
    tenantNotifications: TenantNotificationService;
  },
  input: EmitDelegateNotificationInput,
): Promise<{ emitted: boolean; outboxId?: string }> {
  const emails = uniqueEmails(input.recipientEmails);
  if (emails.length === 0) {
    return { emitted: false };
  }

  const loaded = await loadAutomaticNotificationTemplate(
    deps.db,
    input.templateCode,
  );
  if (!loaded) {
    return { emitted: false };
  }

  const rendered = renderNotificationTemplate(loaded, input.context);
  const context = {
    ...input.context,
    subject: rendered.subject,
    body: rendered.body,
  };
  applyNotificationActionLabel(context, input.templateCode);

  const ref = await deps.tenantNotifications.emit({
    type: TenantNotificationType.EMAIL_TEST,
    recipients: emails.map((email) => ({
      type: RecipientType.EMAIL,
      ref: email,
    })),
    title: rendered.subject,
    body: rendered.body,
    context,
    idempotencyKey: input.idempotencyKey,
  });

  return { emitted: true, outboxId: ref.outboxId };
}
