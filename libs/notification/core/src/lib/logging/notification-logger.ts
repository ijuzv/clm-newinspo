export interface NotificationLogContext {
  notificationId?: string;
  outboxId?: string;
  deliveryId?: string;
  correlationId?: string;
  clientSlug?: string;
  workerPlane?: 'admin' | 'tenant';
  channel?: string;
  event?: string;
}

export function logNotification(
  level: 'info' | 'warn' | 'error',
  message: string,
  context: NotificationLogContext = {},
): void {
  const payload = {
    level,
    message,
    subsystem: 'notification',
    timestamp: new Date().toISOString(),
    ...context,
  };
  const line = JSON.stringify(payload);
  if (level === 'error') {
    console.error(line);
  } else if (level === 'warn') {
    console.warn(line);
  } else {
    console.log(line);
  }
}
