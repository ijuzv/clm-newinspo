import { clientFetch } from '../../../lib/query.js';
import type {
  RepositoryActionResponse,
  RepositoryContractDetail,
  RepositoryContractListItem,
} from '../lib/repository-types.js';

const BASE = '/contract-management/repository';

export type RepositoryListResponse = {
  items: RepositoryContractListItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
};

export type RepositoryAction = 'renew' | 'suspend' | 'amend';

export const contractRepositoryApi = {
  list: (params?: {
    search?: string;
    page?: number;
    pageSize?: number;
    status?: string;
    /** Permission component code (same pattern as contracts `tabType`). */
    tabType?: string;
    invited?: boolean;
  }) => {
    const q = new URLSearchParams();
    // tabType first — same query order as `/form-submissions?tabType=...`
    if (params?.tabType) q.set('tabType', params.tabType);
    if (params?.search) q.set('search', params.search);
    if (params?.status && params.status !== 'all') {
      q.set('status', params.status);
    }
    if (params?.page) q.set('page', String(params.page));
    if (params?.pageSize) q.set('pageSize', String(params.pageSize));
    if (params?.invited) q.set('invited', 'true');
    const s = q.toString();
    return clientFetch<RepositoryListResponse>(`${BASE}${s ? `?${s}` : ''}`);
  },

  get: (id: string) =>
    clientFetch<RepositoryContractDetail>(`${BASE}/${id}`),

  action: (
    id: string,
    action: RepositoryAction,
    comments?: string,
  ) =>
    clientFetch<RepositoryActionResponse>(`${BASE}/${id}/actions`, {
      method: 'POST',
      body: JSON.stringify({ action, comments }),
    }),
};
