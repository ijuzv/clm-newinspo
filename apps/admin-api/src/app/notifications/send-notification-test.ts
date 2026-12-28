import { BadRequestException } from '@nestjs/common';
import { AdminPrismaService } from '@clm/admin-database';
import { NotificationChannelType, RecipientType } from '@clm/notification-core';
import {
  AdminNotificationService,
  AdminNotificationType,
} from '@clm/notification-admin';
import { ADMIN_TEMPLATES, interpolate, parseSendTestTypes as parseTypes } from '@clm/notification-templates';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { ApiError } from '../common/api-error.js';
import { ActorPermissionsService } from '../common/actor-permissions.service.js';
import { resolveActorProfileId } from '../user-management/common/actor.js';

const SAMPLE_URL = 'https://clm.example.com/admin';

const SAMPLE_DATA: Record<string, string> = {
  clientName: 'Acme Corporation',
  clientSlug: 'acme',
  expiryDate: '31/12/2026',
  jobName: 'tenant-provision',
  error: 'Connection timed out',
  message: 'CPU crossed the threshold.',
  name: 'Ada Owner',
  displayId: 'TNT-0042',
  slug: 'acme',
  email: 'ada@acme.example',
  password: 'temporary-password',
  reason: 'Missing company registration.',
  subject: 'Cannot upload the signed contract',
  tenantName: 'Acme Corporation',
  comment: 'Reset the storage quota and retried the upload.',
};

/** null = send the mail with no button. */
const ADMIN_BUTTON: Record<string, string | null> = {
  'admin.client.onboarded': null,
  'admin.license.expiring': 'Review License',
  'admin.job.failed': 'View Job',
  'admin.infra.alert': 'View Alert',
  'admin.audit.event': null,
  'admin.tenant.invite': 'Complete Registration',
  'admin.tenant.pending_review': 'Review Registration',
  'admin.tenant.approved': 'Open Provisioning',
  'admin.tenant.rejected': null,
  'admin.tenant.clarification': 'Provide Clarification',
  'admin.tenant.provisioned': 'Activate Tenant',
  'admin.tenant.active': 'Sign in',
  'admin.ticket.raised': 'View Ticket',
  'admin.ticket.escalated': 'Review Escalation',
  'admin.ticket.resolved': 'View Ticket',
};

const ADMIN_TYPE_BY_KEY = new Map(
  Object.values(AdminNotificationType).map((value) => [`admin.${value}`, value]),
);

export function adminSendTestTypeCodes(): string[] {
  return ADMIN_TEMPLATES.map((template) => template.key);
}

export function parseSendTestTypes(raw: string, allowed: readonly string[]): string[] {
  return parseTypes(raw, allowed, (unknown) => {
    throw new BadRequestException(
      unknown.length
        ? `Unknown notification type: ${unknown.join(', ')}`
        : 'type is required',
    );
  });
}

export async function assertAdminNotificationAdmin(
  db: AdminPrismaService,
  actorPermissions: ActorPermissionsService,
  session: UserSession,
): Promise<void> {
  const actorId = await resolveActorProfileId(db, session);
  const { isAdmin } = await actorPermissions.resolveForProfile(actorId);
  if (!isAdmin) {
    throw new ApiError(
      'FORBIDDEN',
      'Notification test send is available to super admin users only',
    );
  }
}

export async function sendAdminNotificationTests(deps: {
  notifications: AdminNotificationService;
  mail: string;
  types: string[];
  data?: Record<string, unknown>;
}): Promise<Array<{ type: string; status: 'queued'; outboxId: string }>> {
  const contextBase = { ...SAMPLE_DATA, ...(deps.data ?? {}) };
  const results = [];

  for (const key of deps.types) {
    const template = ADMIN_TEMPLATES.find((row) => row.key === key);
    const type = ADMIN_TYPE_BY_KEY.get(key);
    if (!template || !type) {
      throw new BadRequestException(`Unknown notification type: ${key}`);
    }
    const button = ADMIN_BUTTON[key];
    const context: Record<string, unknown> = { ...contextBase };
    if (button) {
      if (context.actionUrl == null || context.actionUrl === '') {
        context.actionUrl = SAMPLE_URL;
      }
      context.actionLabel = button;
      delete context.hideActionButton;
    } else {
      delete context.actionLabel;
      context.hideActionButton = true;
    }
    const title = interpolate(template.title, context);
    const body = interpolate(template.body, context);
    const subjectSource = 'subject' in template ? template.subject : undefined;
    const subject = subjectSource ? interpolate(subjectSource, context) : title;
    const ref = await deps.notifications.emit({
      type,
      recipients: [{ type: RecipientType.EMAIL, ref: deps.mail }],
      title: subject,
      body,
      context: { ...context, subject, body },
      channels: [NotificationChannelType.EMAIL],
      idempotencyKey: `send-test:${key}:${deps.mail}:${Date.now()}`,
    });
    results.push({ type: key, status: 'queued' as const, outboxId: ref.outboxId });
  }

  return results;
}
