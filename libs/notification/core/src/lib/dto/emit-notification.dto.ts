import type {
  NotificationChannelType,
  NotificationPriority,
  RecipientType,
} from '../types/enums.js';

export interface RecipientInput {
  type: RecipientType;
  ref: string;
}

export interface EmitNotificationParams {
  type: string;
  title: string;
  body: string;
  recipients: RecipientInput[];
  context?: Record<string, unknown>;
  channels?: NotificationChannelType[];
  priority?: NotificationPriority;
  idempotencyKey?: string;
  metadata?: Record<string, unknown>;
}

export interface NotificationRef {
  id: string;
  outboxId: string;
}
