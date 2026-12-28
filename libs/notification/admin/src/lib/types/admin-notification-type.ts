import { NotificationChannelType } from '@clm/notification-core';

export enum AdminNotificationType {
  CLIENT_ONBOARDED = 'client.onboarded',
  LICENSE_EXPIRING = 'license.expiring',
  JOB_FAILED = 'job.failed',
  INFRA_ALERT = 'infra.alert',
  AUDIT_EVENT = 'audit.event',
  TENANT_INVITE = 'tenant.invite',
  TENANT_PENDING_REVIEW = 'tenant.pending_review',
  TENANT_APPROVED = 'tenant.approved',
  TENANT_REJECTED = 'tenant.rejected',
  TENANT_CLARIFICATION = 'tenant.clarification',
  TENANT_PROVISIONED = 'tenant.provisioned',
  TENANT_ACTIVE = 'tenant.active',
  TICKET_RAISED = 'ticket.raised',
  TICKET_ESCALATED = 'ticket.escalated',
  TICKET_RESOLVED = 'ticket.resolved',
}

export const ADMIN_DEFAULT_CHANNELS: Record<
  AdminNotificationType,
  NotificationChannelType[]
> = {
  [AdminNotificationType.CLIENT_ONBOARDED]: [
    NotificationChannelType.EMAIL,
    NotificationChannelType.IN_APP,
  ],
  [AdminNotificationType.LICENSE_EXPIRING]: [
    NotificationChannelType.EMAIL,
    NotificationChannelType.IN_APP,
  ],
  [AdminNotificationType.JOB_FAILED]: [
    NotificationChannelType.EMAIL,
    NotificationChannelType.IN_APP,
  ],
  [AdminNotificationType.INFRA_ALERT]: [
    NotificationChannelType.EMAIL,
    NotificationChannelType.SMS,
    NotificationChannelType.IN_APP,
  ],
  [AdminNotificationType.AUDIT_EVENT]: [NotificationChannelType.IN_APP],
  [AdminNotificationType.TENANT_INVITE]: [NotificationChannelType.EMAIL],
  [AdminNotificationType.TENANT_PENDING_REVIEW]: [
    NotificationChannelType.EMAIL,
    NotificationChannelType.IN_APP,
  ],
  [AdminNotificationType.TENANT_APPROVED]: [
    NotificationChannelType.EMAIL,
    NotificationChannelType.IN_APP,
  ],
  [AdminNotificationType.TENANT_REJECTED]: [NotificationChannelType.EMAIL],
  [AdminNotificationType.TENANT_CLARIFICATION]: [NotificationChannelType.EMAIL],
  [AdminNotificationType.TENANT_PROVISIONED]: [
    NotificationChannelType.EMAIL,
    NotificationChannelType.IN_APP,
  ],
  [AdminNotificationType.TENANT_ACTIVE]: [NotificationChannelType.EMAIL],
  [AdminNotificationType.TICKET_RAISED]: [NotificationChannelType.EMAIL],
  [AdminNotificationType.TICKET_ESCALATED]: [
    NotificationChannelType.EMAIL,
    NotificationChannelType.IN_APP,
  ],
  [AdminNotificationType.TICKET_RESOLVED]: [NotificationChannelType.EMAIL],
};

export function adminTemplateKey(type: AdminNotificationType): string {
  return `admin.${type}`;
}
