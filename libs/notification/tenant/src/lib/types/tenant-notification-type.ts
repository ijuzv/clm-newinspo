import { NotificationChannelType } from '@clm/notification-core';

export enum TenantNotificationType {
  CONTRACT_SUBMITTED = 'contract.submitted',
  CONTRACT_APPROVED = 'contract.approved',
  CONTRACT_COMPLETED = 'contract.completed',
  CONTRACT_EXECUTED = 'contract.executed',
  CONTRACT_REJECTED = 'contract.rejected',
  CONTRACT_REFERRED_BACK = 'contract.referred_back',
  WORKFLOW_ASSIGNED = 'workflow.assigned',
  SIGNATURE_COMPLETED = 'signature.completed',
  USER_INVITED = 'user.invited',
  ESIGN_INVITE = 'esign.invite',
  ESIGN_DECLINED = 'esign.declined',
  ESIGN_EXPIRED = 'esign.expired',
  ESIGN_LEVEL_COMPLETED = 'esign.level_completed',
  ESIGN_RUN_COMPLETED = 'esign.run_completed',
  /** Sample / ad-hoc email with caller-supplied subject + body */
  EMAIL_TEST = 'email.test',
}

/**
 * Base channels per type.
 * Slack is appended in TenantNotificationService.emit when a default Slack connector exists.
 */
export const TENANT_DEFAULT_CHANNELS: Record<
  TenantNotificationType,
  NotificationChannelType[]
> = {
  [TenantNotificationType.CONTRACT_SUBMITTED]: [
    NotificationChannelType.EMAIL,
    NotificationChannelType.IN_APP,
    NotificationChannelType.SLACK,
  ],
  [TenantNotificationType.CONTRACT_APPROVED]: [
    NotificationChannelType.EMAIL,
    NotificationChannelType.IN_APP,
    NotificationChannelType.SLACK,
  ],
  [TenantNotificationType.CONTRACT_COMPLETED]: [
    NotificationChannelType.EMAIL,
    NotificationChannelType.IN_APP,
  ],
  [TenantNotificationType.CONTRACT_EXECUTED]: [
    NotificationChannelType.EMAIL,
    NotificationChannelType.IN_APP,
  ],
  [TenantNotificationType.CONTRACT_REJECTED]: [NotificationChannelType.EMAIL],
  [TenantNotificationType.CONTRACT_REFERRED_BACK]: [
    NotificationChannelType.EMAIL,
  ],
  [TenantNotificationType.WORKFLOW_ASSIGNED]: [
    NotificationChannelType.EMAIL,
    NotificationChannelType.IN_APP,
    NotificationChannelType.PUSH,
    NotificationChannelType.SLACK,
  ],
  [TenantNotificationType.SIGNATURE_COMPLETED]: [
    NotificationChannelType.EMAIL,
    NotificationChannelType.IN_APP,
    NotificationChannelType.SLACK,
  ],
  [TenantNotificationType.USER_INVITED]: [
    NotificationChannelType.EMAIL,
    NotificationChannelType.SLACK,
  ],
  [TenantNotificationType.ESIGN_INVITE]: [
    NotificationChannelType.EMAIL,
    NotificationChannelType.SLACK,
  ],
  [TenantNotificationType.ESIGN_DECLINED]: [
    NotificationChannelType.EMAIL,
    NotificationChannelType.SLACK,
  ],
  [TenantNotificationType.ESIGN_EXPIRED]: [
    NotificationChannelType.EMAIL,
    NotificationChannelType.SLACK,
  ],
  [TenantNotificationType.ESIGN_LEVEL_COMPLETED]: [
    NotificationChannelType.IN_APP,
  ],
  [TenantNotificationType.ESIGN_RUN_COMPLETED]: [
    NotificationChannelType.IN_APP,
  ],
  [TenantNotificationType.EMAIL_TEST]: [NotificationChannelType.EMAIL],
};

export function tenantTemplateKey(type: TenantNotificationType): string {
  return `tenant.${type}`;
}
