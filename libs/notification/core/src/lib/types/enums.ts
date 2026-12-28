export enum NotificationChannelType {
  EMAIL = 'email',
  SMS = 'sms',
  PUSH = 'push',
  IN_APP = 'in_app',
  SLACK = 'slack',
}

export enum NotificationStatus {
  PENDING = 'pending',
  DELIVERED = 'delivered',
  PARTIALLY_DELIVERED = 'partially_delivered',
  FAILED = 'failed',
}

export enum DeliveryStatus {
  PENDING = 'pending',
  DELIVERED = 'delivered',
  FAILED = 'failed',
  SKIPPED = 'skipped',
}

export enum DeliveryAttemptStatus {
  ATTEMPTING = 'attempting',
  SUCCEEDED = 'succeeded',
  FAILED = 'failed',
}

export enum NotificationOutboxStatus {
  PENDING = 'pending',
  PROCESSING = 'processing',
  PUBLISHED = 'published',
  FAILED = 'failed',
}

export enum RecipientType {
  USER = 'user',
  GROUP = 'group',
  ROLE = 'role',
  EMAIL = 'email',
}

export enum NotificationPriority {
  LOW = 'low',
  NORMAL = 'normal',
  HIGH = 'high',
  CRITICAL = 'critical',
}
