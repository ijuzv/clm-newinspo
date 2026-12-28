export interface ProviderResult {
  success: boolean;
  externalId?: string;
  error?: string;
}

export interface EmailMessage {
  to: string;
  subject: string;
  html?: string;
  text?: string;
  from?: string;
  cc?: string | string[];
  bcc?: string | string[];
}

export interface SmsMessage {
  to: string;
  body: string;
}

export interface PushMessage {
  token: string;
  title: string;
  body: string;
  data?: Record<string, string>;
}

export interface InAppPayload {
  userId: string;
  notificationId: string;
  title: string;
  body: string;
  metadata?: Record<string, unknown>;
}

export interface SlackMessage {
  webhookUrl: string;
  text: string;
  /** Optional channel override for some webhook apps */
  channel?: string;
}

export interface EmailProvider {
  send(message: EmailMessage): Promise<ProviderResult>;
}

export interface SmsProvider {
  send(message: SmsMessage): Promise<ProviderResult>;
}

export interface PushProvider {
  send(message: PushMessage): Promise<ProviderResult>;
}

export interface InAppProvider {
  deliver(payload: InAppPayload): Promise<ProviderResult>;
}

export interface SlackProvider {
  send(message: SlackMessage): Promise<ProviderResult>;
}
