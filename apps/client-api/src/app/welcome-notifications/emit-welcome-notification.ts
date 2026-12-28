import { RecipientType } from '@clm/notification-core';
import { TenantNotificationService, TenantNotificationType } from '@clm/notification-tenant';
import type { PrismaService } from '@clm/client-database';
import type {
  EvaluationNotificationTemplateCode,
  ProposalAwardNotificationTemplateCode,
  RfpSubmissionNotificationTemplateCode,
  RfpWorkflowNotificationTemplateCode,
  UserNotificationTemplateCode,
  VendorNotificationTemplateCode,
} from '../workflow-notifications/template-codes.js';
import {
  loadAutomaticNotificationTemplate,
  renderNotificationTemplate,
} from '../workflow-notifications/load-automatic-template.js';
import { applyNotificationActionLabel } from '../workflow-notifications/notification-action-labels.js';
import { uniqueEmails } from '../workflow-notifications/resolve-recipient-emails.js';

export type NotificationTemplateCode =
  | UserNotificationTemplateCode
  | VendorNotificationTemplateCode
  | RfpWorkflowNotificationTemplateCode
  | ProposalAwardNotificationTemplateCode
  | EvaluationNotificationTemplateCode
  | RfpSubmissionNotificationTemplateCode;

export type EmitWelcomeNotificationInput = {
  templateCode: NotificationTemplateCode;
  recipientEmails: string[];
  /** SES CC — excluded from TO when overlapping. */
  ccEmails?: string[];
  context: Record<string, unknown>;
  idempotencyKey: string;
};

/**
 * Loads DB template by code — skips when type/template missing (data team owns seed).
 */
export async function emitWelcomeNotification(
  deps: {
    db: PrismaService;
    tenantNotifications: TenantNotificationService;
  },
  input: EmitWelcomeNotificationInput,
): Promise<{ emitted: boolean; outboxId?: string }> {
  const toSet = new Set(uniqueEmails(input.recipientEmails));
  const ccEmails = uniqueEmails(input.ccEmails ?? []).filter(
    (email) => !toSet.has(email),
  );
  const emails = [...toSet];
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
    ...(ccEmails.length ? { cc: ccEmails } : {}),
  });

  return { emitted: true, outboxId: ref.outboxId };
}
