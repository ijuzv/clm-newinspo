import { RecipientType } from '@clm/notification-core';
import {
  TenantNotificationService,
  TenantNotificationType,
} from '@clm/notification-tenant';
import type { PrismaService } from '@clm/client-database';
import type {
  EvaluationNotificationTemplateCode,
  WorkflowNotificationTemplateCode,
} from './template-codes.js';
import {
  EVALUATION_NOTIFICATION_TEMPLATE_CODE,
  SLA_NOTIFICATION_TEMPLATE,
  WORKFLOW_NOTIFICATION_TEMPLATE_CODE,
} from './template-codes.js';
import {
  loadAutomaticNotificationTemplate,
  renderNotificationTemplate,
} from './load-automatic-template.js';
import { applyNotificationActionLabel } from './notification-action-labels.js';
import { uniqueEmails } from './resolve-recipient-emails.js';

/**
 * If the DB template already has {{action_link}} / {{magicLink}}, interpolation filled it.
 * Otherwise append the sign URL so the email is never link-less.
 */
function ensureSignLinkInBody(
  body: string,
  rawTemplateBody: string,
  signLink: string,
): string {
  if (!signLink) return body;
  if (/\{\{\s*(action_link|magicLink)\s*\}\}/.test(rawTemplateBody)) {
    return body;
  }
  if (body.includes(signLink)) return body;
  return body.trim() ? `${body.trim()}\n\n${signLink}` : signLink;
}

/** Maps builder template type codes to tenant emit types (channels + worker metadata). */
const EMIT_TYPE_BY_TEMPLATE_CODE: Record<
  WorkflowNotificationTemplateCode | EvaluationNotificationTemplateCode,
  TenantNotificationType
> = {
  [WORKFLOW_NOTIFICATION_TEMPLATE_CODE.PENDING]:
    TenantNotificationType.WORKFLOW_ASSIGNED,
  [WORKFLOW_NOTIFICATION_TEMPLATE_CODE.APPROVED]:
    TenantNotificationType.CONTRACT_APPROVED,
  [WORKFLOW_NOTIFICATION_TEMPLATE_CODE.COMPLETED]:
    TenantNotificationType.CONTRACT_COMPLETED,
  [WORKFLOW_NOTIFICATION_TEMPLATE_CODE.EXECUTED]:
    TenantNotificationType.CONTRACT_EXECUTED,
  [WORKFLOW_NOTIFICATION_TEMPLATE_CODE.REJECTED]:
    TenantNotificationType.CONTRACT_REJECTED,
  [WORKFLOW_NOTIFICATION_TEMPLATE_CODE.REFER_BACK]:
    TenantNotificationType.CONTRACT_REFERRED_BACK,
  [SLA_NOTIFICATION_TEMPLATE.AUTO_APPROVED.code]:
    TenantNotificationType.CONTRACT_APPROVED,
  [SLA_NOTIFICATION_TEMPLATE.ESCALATED.code]:
    TenantNotificationType.WORKFLOW_ASSIGNED,
  [WORKFLOW_NOTIFICATION_TEMPLATE_CODE.ESIGN_INVITE]:
    TenantNotificationType.ESIGN_INVITE,
  [WORKFLOW_NOTIFICATION_TEMPLATE_CODE.ESIGN_DECLINED]:
    TenantNotificationType.ESIGN_DECLINED,
  [WORKFLOW_NOTIFICATION_TEMPLATE_CODE.ESIGN_EXPIRED]:
    TenantNotificationType.ESIGN_EXPIRED,
  [WORKFLOW_NOTIFICATION_TEMPLATE_CODE.ESIGN_TRIGGER]:
    TenantNotificationType.ESIGN_INVITE,
  [EVALUATION_NOTIFICATION_TEMPLATE_CODE.PENDING]:
    TenantNotificationType.WORKFLOW_ASSIGNED,
  [EVALUATION_NOTIFICATION_TEMPLATE_CODE.CLARIFICATION_REQUESTED]:
    TenantNotificationType.WORKFLOW_ASSIGNED,
  [EVALUATION_NOTIFICATION_TEMPLATE_CODE.FINAL_AWARD_ESCALATION]:
    TenantNotificationType.WORKFLOW_ASSIGNED,
};

export type EmitWorkflowNotificationInput = {
  templateCode:
    | WorkflowNotificationTemplateCode
    | EvaluationNotificationTemplateCode;
  recipientEmails: string[];
  /** SES CC — excluded from TO when overlapping. */
  ccEmails?: string[];
  context: Record<string, unknown>;
  idempotencyKey: string;
  /**
   * When false, still emit with zero email recipients (in-app e-sign events).
   * Default true — workflow callers skip silently with no emails.
   */
  requireRecipients?: boolean;
};

/**
 * Single entry point: load DB template (if any), interpolate subject/body, enqueue outbox.
 * Falls back to in-code catalog via TenantNotificationService when no DB template exists.
 * Skips silently when there are no recipients (unless requireRecipients is false).
 */
export async function emitWorkflowNotification(
  deps: {
    db: PrismaService;
    tenantNotifications: TenantNotificationService;
  },
  input: EmitWorkflowNotificationInput,
): Promise<{ emitted: boolean; outboxId?: string }> {
  const toSet = new Set(uniqueEmails(input.recipientEmails));
  const ccEmails = uniqueEmails(input.ccEmails ?? []).filter(
    (email) => !toSet.has(email),
  );
  const emails = [...toSet];
  const requireRecipients = input.requireRecipients !== false;
  if (requireRecipients && emails.length === 0) {
    return { emitted: false };
  }

  const loaded = await loadAutomaticNotificationTemplate(
    deps.db,
    input.templateCode,
  );

  let title: string | undefined;
  let body: string | undefined;
  const context = { ...input.context };
  // Builder templates use {{action_link}}; e-sign catalog uses {{magicLink}}.
  const signLink = String(
    context.action_link ?? context.magicLink ?? '',
  ).trim();
  if (signLink) {
    context.action_link = signLink;
    context.magicLink = signLink;
  }

  if (loaded) {
    const rendered = renderNotificationTemplate(loaded, context);
    title = rendered.subject;
    body = ensureSignLinkInBody(rendered.body, loaded.body, signLink);
    context.subject = rendered.subject;
    context.body = body;
  } else if (
    input.templateCode ===
    EVALUATION_NOTIFICATION_TEMPLATE_CODE.FINAL_AWARD_ESCALATION
  ) {
    // DB template missing (e.g. V134 not applied) — do not fall back to generic
    // "new approval request" catalog copy.
    const rfpName = String(context.rfp_name ?? context.workflowName ?? 'RFP');
    const rfpNumber = String(context.rfp_number ?? '').trim();
    const reason = String(
      context.escalation_reason ?? context.message ?? '',
    ).trim();
    title = `Final Award Escalation — ${rfpName}`;
    body = [
      'Dear Approver,',
      '',
      `Final award selection for RFP ${rfpName}${rfpNumber ? ` (${rfpNumber})` : ''} has been escalated for your attention.`,
      reason ? `\n${reason}\n` : '',
      'Please review and take action using the link below:',
      '',
      signLink,
      '',
      'Regards,',
      'CLM',
    ]
      .filter((line, i, arr) => !(line === '' && arr[i - 1] === ''))
      .join('\n');
    context.subject = title;
    context.body = body;
  }

  applyNotificationActionLabel(context, input.templateCode);

  const emitType = EMIT_TYPE_BY_TEMPLATE_CODE[input.templateCode];

  const ref = await deps.tenantNotifications.emit({
    type: emitType,
    recipients: emails.map((email) => ({
      type: RecipientType.EMAIL,
      ref: email,
    })),
    title,
    body,
    context,
    idempotencyKey: input.idempotencyKey,
    ...(ccEmails.length ? { cc: ccEmails } : {}),
  });

  return { emitted: true, outboxId: ref.outboxId };
}
