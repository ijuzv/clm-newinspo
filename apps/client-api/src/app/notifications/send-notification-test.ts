import { BadRequestException, ForbiddenException } from '@nestjs/common';
import type { PrismaService } from '@clm/client-database';
import { RecipientType, NotificationChannelType } from '@clm/notification-core';
import { parseSendTestTypes as parseTypes } from '@clm/notification-templates';
import {
  TenantNotificationService,
  TenantNotificationType,
} from '@clm/notification-tenant';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import type { ActorPermissionsService } from '../common/actor-permissions.service.js';
import {
  applyNotificationActionLabel,
  clientNotificationTypeCodes,
} from '../workflow-notifications/notification-action-labels.js';
import {
  loadAutomaticNotificationTemplate,
  renderNotificationTemplate,
} from '../workflow-notifications/load-automatic-template.js';

const SAMPLE_LINK = 'https://clm.example.com/requests/CTR-2026-0042';

/** Used when `data` is omitted. Caller keys override these. */
const SAMPLE_DATA: Record<string, string> = {
  contract_id: 'CTR-2026-0042',
  vendor_name: 'Acme Supplies Ltd',
  rejection_reason: 'Missing counterparty signature',
  reason: 'Missing counterparty signature',
  action_link: SAMPLE_LINK,
  redirect_link: SAMPLE_LINK,
  magicLink: SAMPLE_LINK,
  login_link: 'https://clm.example.com/login',
  submitted_date: '15/07/2026',
  request_date: '15/07/2026',
  declined_date: '16/07/2026',
  disabled_date: '29/07/2026',
  fulfilled_date: '30/07/2026',
  auto_approval_date: '15/07/2026',
  expiration_date: '20/07/2026',
  published_date: '01/09/2026',
  previous_deadline: '10/08/2026',
  submission_deadline: '18/08/2026',
  submission_start_date: '01/08/2026',
  awarded_date: '20/09/2026',
  response_deadline: '25/09/2026',
  sla: 'If no action is taken by 20/07/2026 14:30 UTC, this request will be automatically approved.',
  requester_name: 'Alex Requestor',
  requestor_name: 'Alex Requestor',
  approver_name: 'Jordan Approver',
  signer_name: 'Sam Signer',
  user_name: 'Alex Requestor',
  recipient_name: 'Vignesh U',
  actual_user_name: 'Ada Owner',
  delegate_user_name: 'Sam Delegate',
  decline_reason: 'Incorrect party details',
  start_date: '01/01/2026',
  end_date: '31/12/2026',
  rfp_name: 'Cloud Infrastructure RFP',
  rfp_title: 'Cloud Infrastructure RFP',
  rfp_number: 'RFP-2026-0018',
  organization_name: 'Acme Corporation',
  organisation_name: 'Acme Corporation',
  clarification_subject: 'Delivery timeline',
  proposals_received: '4',
  invited_vendors: '6',
  escalation_reason: 'Award selection was escalated by the tenant admin.',
  message: 'Please review this item.',
  email: 'vendor@acme.example',
  password: 'temporary-password',
  title: 'Master services agreement',
  workflowName: 'Contract approval',
  approvedBy: 'Jordan Approver',
  name: 'Alex Requestor',
  role: 'Signer',
  block: 'Counterparty',
  levelStepName: 'Signature',
};

export type SendNotificationTestResult = {
  type: string;
  status: 'queued' | 'skipped';
  outboxId?: string;
  reason?: string;
};

export function parseSendTestTypes(raw: string, allowed: readonly string[]): string[] {
  return parseTypes(raw, allowed, (unknown) => {
    throw new BadRequestException(
      unknown.length
        ? `Unknown notification type: ${unknown.join(', ')}`
        : 'type is required',
    );
  });
}

export function notificationTestContext(
  data?: Record<string, unknown>,
): Record<string, unknown> {
  return { ...SAMPLE_DATA, ...(data ?? {}) };
}

export async function assertClientNotificationAdmin(
  db: PrismaService,
  actorPermissions: ActorPermissionsService,
  session: UserSession,
): Promise<void> {
  const email = session.user.email?.trim();
  if (!email) {
    throw new ForbiddenException('Notification test send is available to admin users only');
  }
  const profile = await db.userProfile.findFirst({
    where: { email, isActive: true },
    select: { id: true },
  });
  if (!profile) {
    throw new ForbiddenException('Notification test send is available to admin users only');
  }
  const { isAdmin } = await actorPermissions.resolveForProfile(profile.id);
  if (!isAdmin) {
    throw new ForbiddenException('Notification test send is available to admin users only');
  }
}

export async function sendClientNotificationTests(deps: {
  db: PrismaService;
  tenantNotifications: TenantNotificationService;
  mail: string;
  types: string[];
  data?: Record<string, unknown>;
}): Promise<SendNotificationTestResult[]> {
  const base = notificationTestContext(deps.data);
  const results: SendNotificationTestResult[] = [];

  for (const type of deps.types) {
    const loaded = await loadAutomaticNotificationTemplate(deps.db, type);
    if (!loaded) {
      results.push({
        type,
        status: 'skipped',
        reason: 'No active template',
      });
      continue;
    }
    const context = { ...base };
    applyNotificationActionLabel(context, type);
    const rendered = renderNotificationTemplate(loaded, context);
    context.subject = rendered.subject;
    context.body = rendered.body;
    const ref = await deps.tenantNotifications.emit({
      type: TenantNotificationType.EMAIL_TEST,
      recipients: [{ type: RecipientType.EMAIL, ref: deps.mail }],
      title: rendered.subject,
      body: rendered.body,
      context,
      channels: [NotificationChannelType.EMAIL],
      idempotencyKey: `send-test:${type}:${deps.mail}:${Date.now()}`,
    });
    results.push({ type, status: 'queued', outboxId: ref.outboxId });
  }

  return results;
}

export function clientSendTestTypeCodes(): string[] {
  return clientNotificationTypeCodes();
}
