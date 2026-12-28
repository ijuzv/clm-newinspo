import { clientFetch, clientFetchBlob } from '../../../lib/query.js';
import type {
  AskAiProposalSearchResponse,
  CreateProposalBody,
  ProposalDetail,
  ProposalHistoryItem,
  ProposalListParams,
  ProposalListResponse,
  SaveProposalBody,
  VendorRfpOpenResponse,
} from './types.js';

export const proposalsApi = {
  list: (rfpSubmissionId?: string, invited?: boolean, paging?: ProposalListParams) => {
    const q = new URLSearchParams();
    if (rfpSubmissionId) q.set('rfpSubmissionId', rfpSubmissionId);
    if (invited) q.set('invited', 'true');
    if (paging) {
      q.set('page', String(paging.page));
      q.set('pageSize', String(paging.pageSize));
      if (paging.status) q.set('status', paging.status);
      if (paging.search) q.set('search', paging.search);
    }
    const s = q.toString();
    return clientFetch<ProposalListResponse>(`/proposals${s ? `?${s}` : ''}`);
  },
  /** Ask AI scope (same access rules as Ask AI chat); contains match on proposal code. */
  askAiSearch: (proposalCode: string, pageSize: number) =>
    clientFetch<AskAiProposalSearchResponse>(
      `/ask-ai/proposals?${new URLSearchParams({
        proposalCode,
        pageSize: String(pageSize),
      })}`,
    ),
  openRfp: (rfpSubmissionId: string) =>
    clientFetch<VendorRfpOpenResponse>(
      `/proposals/rfp/${rfpSubmissionId}/open`,
    ),
  declineRfp: (rfpSubmissionId: string, reason: string) =>
    clientFetch<{
      rfpSubmissionId: string;
      invitationStatus: string;
      canDecline: boolean;
    }>(`/proposals/rfp/${rfpSubmissionId}/decline`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),
  withdraw: (id: string, reason: string) =>
    clientFetch<ProposalDetail>(`/proposals/${id}/withdraw`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),
  get: (id: string) => clientFetch<ProposalDetail>(`/proposals/${id}`),
  downloadAttachmentsZip: (id: string) =>
    clientFetchBlob(`/proposals/${id}/attachments.zip`),
  create: (body: CreateProposalBody) =>
    clientFetch<ProposalDetail>('/proposals', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  save: (id: string, body: SaveProposalBody) =>
    clientFetch<ProposalDetail>(`/proposals/${id}`, {
      method: 'PUT',
      body: JSON.stringify(body),
    }),
  resubmit: (id: string, body: SaveProposalBody) =>
    clientFetch<ProposalDetail>(`/proposals/${id}/resubmit`, {
      method: 'PUT',
      body: JSON.stringify(body),
    }),
  markViewed: (id: string) =>
    clientFetch<{ success: boolean; message: string }>(
      `/proposals/${id}/mark-viewed`,
      {
        method: 'POST',
      },
    ),
  getHistory: (id: string) =>
    clientFetch<ProposalHistoryItem[]>(`/proposals/${id}/history`),
};
