/**
 * Limit-notify types for seat / storage capacity alerts to tenant admins.
 */
export const LIMIT_NOTIFY_TYPE = {
  SEAT: 'SEAT',
  MEMORY: 'MEMORY',
  OTHER: 'OTHER',
} as const;

export type LimitNotifyType =
  (typeof LIMIT_NOTIFY_TYPE)[keyof typeof LIMIT_NOTIFY_TYPE];

export const LIMIT_NOTIFY_TYPES = Object.values(
  LIMIT_NOTIFY_TYPE,
) as LimitNotifyType[];

export const LIMIT_NOTIFY_BODY_MAX_LENGTH = 5000;

/** Env / Secrets Manager key (loaded via APP_SECRETS_ARN → process.env). */
export const ADMIN_PORTAL_URL_ENV = 'ADMIN_PORTAL_URL';

export const LIMIT_NOTIFY_FE_MESSAGE =
  'Your concern has been notified to your admin(s). You can contact them for next steps.';
