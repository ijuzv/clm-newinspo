export interface NotificationMetrics {
  notificationsEmitted: number;
  deliveriesSucceeded: number;
  deliveriesFailed: number;
  outboxBacklog: number;
}

const metrics: NotificationMetrics = {
  notificationsEmitted: 0,
  deliveriesSucceeded: 0,
  deliveriesFailed: 0,
  outboxBacklog: 0,
};

export function incrementMetric(
  key: keyof NotificationMetrics,
  by = 1,
): void {
  metrics[key] += by;
}

export function setMetric(
  key: keyof NotificationMetrics,
  value: number,
): void {
  metrics[key] = value;
}

export function getNotificationMetrics(): NotificationMetrics {
  return { ...metrics };
}

export function emitMetricsLog(): void {
  console.log(
    JSON.stringify({
      subsystem: 'notification',
      type: 'metrics',
      timestamp: new Date().toISOString(),
      ...getNotificationMetrics(),
    }),
  );
}
