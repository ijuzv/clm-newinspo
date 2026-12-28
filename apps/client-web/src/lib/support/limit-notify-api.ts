import { clientFetch } from '../query.js';

/** Matches API `LIMIT_NOTIFY_TYPE`. */
export type LimitNotifyType = 'SEAT' | 'MEMORY' | 'OTHER';

export type LimitNotifyResult = {
  ok: true;
  message: string;
  notifiedCount: number;
};

/** POST `/api/support/limit-notify` — notify tenant admins of a capacity concern. */
export function notifyLimitReached(type: LimitNotifyType, body?: string) {
  return clientFetch<LimitNotifyResult>('/support/limit-notify', {
    method: 'POST',
    body: JSON.stringify({
      type,
      ...(body?.trim() ? { body: body.trim() } : {}),
    }),
  });
}
