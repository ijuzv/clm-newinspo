import { NotificationOutboxStatus } from '@clm/notification-core';

/**
 * A previous outbox row with no delivered email is not done.
 * Pending and processing are left to the worker.
 */
export function shouldRequeueOutbox(
  status: string,
  emailDelivered: boolean,
): boolean {
  if (emailDelivered) return false;
  return (
    status === NotificationOutboxStatus.FAILED ||
    status === NotificationOutboxStatus.PUBLISHED
  );
}
