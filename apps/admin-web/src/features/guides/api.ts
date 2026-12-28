import type { GuideBlockConfig, GuideBlockType } from '@clm/guide-content';
import { adminFetch } from '../../lib/api.js';

export type GuideArticleDraft = {
  id: string;
  title: string;
  summary: string;
  moduleCode: string | null;
  sortOrder: number;
  blocks: GuideBlockDraft[];
};

export type GuideRelatedModule = {
  id: string | null;
  code: string;
  name: string;
};

export type GuideBlockDraft = {
  id: string;
  blockType: GuideBlockType;
  sortOrder: number;
  body: string | null;
  config: GuideBlockConfig;
};

export type GuideCollectionDetail = {
  id: string;
  title: string;
  slug: string;
  description: string | null;
  status: 'draft' | 'published';
  publishedAt: string | null;
  sortOrder: number;
  articles: GuideArticleDraft[];
};

export type GuideListItem = {
  id: string;
  title: string;
  slug: string;
  description: string | null;
  status: string;
  publishedAt: string | null;
  updatedAt: string;
  version: number;
  articleCount: number;
  hasMedia: boolean;
};

export type GuideListResponse = {
  items: GuideListItem[];
  total: number;
  page: number;
  pageSize: number;
  sync: GuideSyncState;
};

export type GuideSyncState = {
  pending: boolean;
  pendingTenants: number;
};

export type GuideSyncTenant = {
  id: string;
  name: string;
  slug: string;
  guideSyncPending: boolean;
};

export function listGuides(params: {
  q?: string;
  status?: string;
  page?: number;
}) {
  const search = new URLSearchParams();
  if (params.q) search.set('q', params.q);
  if (params.status) search.set('status', params.status);
  if (params.page) search.set('page', String(params.page));
  search.set('pageSize', '50');
  const qs = search.toString();
  return adminFetch<GuideListResponse>(`/guides?${qs}`);
}

export function getGuide(id: string) {
  return adminFetch<GuideCollectionDetail>(`/guides/${id}`);
}

export function listRelatedModules() {
  return adminFetch<{ items: GuideRelatedModule[] }>('/guides/related-modules');
}

export function createGuide(body: GuideWrite) {
  return adminFetch<GuideCollectionDetail>('/guides', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function updateGuide(id: string, body: GuideWrite) {
  return adminFetch<GuideCollectionDetail>(`/guides/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
}

export function publishGuide(id: string) {
  return adminFetch<GuideCollectionDetail>(`/guides/${id}/publish`, { method: 'POST' });
}

export function unpublishGuide(id: string) {
  return adminFetch<GuideCollectionDetail>(`/guides/${id}/unpublish`, { method: 'POST' });
}

export function deleteGuide(id: string) {
  return adminFetch<{ id: string }>(`/guides/${id}`, { method: 'DELETE' });
}

export function listSyncTenants() {
  return adminFetch<GuideSyncTenant[]>('/guides/sync/tenants');
}

export function syncTenantGuides(tenantId: string) {
  return adminFetch<{ id: string; guideSyncPending: boolean }>(`/guides/sync/${tenantId}`, {
    method: 'POST',
  });
}

export type GuideWrite = {
  title: string;
  description: string | null;
  articles: GuideArticleDraft[];
};
