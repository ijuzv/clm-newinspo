import type {
  DeliveryStatus,
  NotificationChannelType,
  NotificationPriority,
  NotificationStatus,
  RecipientType,
} from '../types/enums.js';

export interface NotificationDto {
  id: string;
  type: string;
  title: string;
  body: string;
  status: NotificationStatus;
  priority: NotificationPriority;
  metadata: Record<string, unknown>;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationRecipientRecord {
  id: string;
  notificationId: string;
  recipientType: RecipientType;
  recipientRef: string;
  resolvedAt: string | null;
}

export interface NotificationDeliveryRecord {
  id: string;
  notificationId: string;
  channel: NotificationChannelType;
  resolvedAddress: string;
  status: DeliveryStatus;
  externalId: string | null;
}

export interface ResolvedRecipient {
  userId?: string;
  email?: string;
  phone?: string;
  pushToken?: string;
}

export interface RenderedContent {
  subject?: string;
  title: string;
  body: string;
  html?: string;
  text?: string;
}

export interface ChannelDeliveryJob {
  notificationId: string;
  channel: NotificationChannelType;
  resolvedAddress: string;
  renderedContent: RenderedContent;
  metadata: Record<string, unknown>;
}
