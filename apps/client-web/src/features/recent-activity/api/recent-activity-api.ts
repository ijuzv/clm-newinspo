import { clientFetch } from '../../../lib/query.js';

export type MyActivityScope = 'mine' | 'all';

export type MyActivityEntityType = 'vendor' | 'contract' | 'approval';

export type MyActivityItem = {
  id: string;
  entityType: MyActivityEntityType;
  entityId: string | null;
  entityLabel: string;
  entityHref: string | null;
  summary: string;
  actorEmail: string | null;
  at: string;
};

export type MyActivityResponse = {
  items: MyActivityItem[];
};

export function fetchMyActivity(
  scope: MyActivityScope,
  limit = 50,
): Promise<MyActivityResponse> {
  const qs = new URLSearchParams({
    scope,
    limit: String(limit),
  });
  return clientFetch<MyActivityResponse>(`/my-activity?${qs.toString()}`);
}
