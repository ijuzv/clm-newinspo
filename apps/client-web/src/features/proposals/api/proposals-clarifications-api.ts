import { clientFetch } from '../../../lib/query.js';
import type { ClarificationDocumentPayload } from '../components/categorized-file-upload-field.js';

export interface ProposalClarificationMessage {
  senderType: 'REQUESTOR' | 'VENDOR' | 'RFP_OWNER' | 'APPROVER' | string;
  senderName: string;
  message: string;
  createdAt: string | null;
}

export interface ProposalClarificationDocument {
  id: string;
  fileName: string | null;
  fileType: string | null;
  downloadUrl: string | null;
  categoryId?: string | null;
  categoryCode?: string | null;
  categoryName?: string | null;
  description?: string | null;
  direction?: string | null;
}

export interface ProposalClarificationItem {
  clarificationId: string;
  vendor?: { id: string | null; name: string | null };
  subject: string;
  status: 'open' | 'vendor_responded' | 'closed' | string;
  closedAt?: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  messages: ProposalClarificationMessage[];
  documents?: ProposalClarificationDocument[];
  categoryId?: string | null;
  categoryCode?: string | null;
  categoryName?: string | null;
}

export interface ListProposalClarificationsResponse {
  items: ProposalClarificationItem[];
}

export interface CreateClarificationRequest {
  subject: string;
  message: string;
  categoryId: string;
  documents?: ClarificationDocumentPayload[];
}

export interface CreateClarificationResponse {
  success?: boolean;
  clarificationId: string;
  status: string;
  createdAt: string | null;
}

export interface RespondClarificationRequest {
  message: string;
  documents?: ClarificationDocumentPayload[];
}

export const proposalClarificationsApi = {
  list: (rfpSubmissionId: string, vendorId?: string) => {
    const params = new URLSearchParams();
    if (vendorId) params.set('vendorId', vendorId);
    const queryString = params.toString();
    return clientFetch<ListProposalClarificationsResponse>(
      `/rfp/${rfpSubmissionId}/clarifications${queryString ? `?${queryString}` : ''}`,
    );
  },

  listForProposal: (
    rfpSubmissionId: string,
    proposalId: string,
    tabType?: string,
  ) => {
    const qs = new URLSearchParams();
    if (tabType) qs.set('tabType', tabType);
    const query = qs.toString();
    return clientFetch<ListProposalClarificationsResponse>(
      `/rfp/${rfpSubmissionId}/proposals/${proposalId}/clarifications${
        query ? `?${query}` : ''
      }`,
    );
  },

  listForRfp: (rfpSubmissionId: string) =>
    clientFetch<ListProposalClarificationsResponse>(
      `/rfp/${rfpSubmissionId}/proposal-clarifications`,
    ),

  create: (rfpSubmissionId: string, body: CreateClarificationRequest) =>
    clientFetch<CreateClarificationResponse>(
      `/rfp/${rfpSubmissionId}/clarifications`,
      {
        method: 'POST',
        body: JSON.stringify(body),
      },
    ),

  respond: (
    rfpSubmissionId: string,
    clarificationId: string,
    body: RespondClarificationRequest,
  ) =>
    clientFetch<{ success: boolean; respondedAt: string }>(
      `/rfp/${rfpSubmissionId}/clarifications/${clarificationId}/respond`,
      {
        method: 'PUT',
        body: JSON.stringify(body),
      },
    ),

  respondBatch: (
    rfpSubmissionId: string,
    proposalId: string,
    clarifications: Array<{
      clarificationId: string;
      vendorResponse: string;
      documents?: ClarificationDocumentPayload[];
    }>,
  ) =>
    clientFetch<{
      success: boolean;
      message?: string;
      results: Array<{
        clarificationId: string;
        success: boolean;
        status: string;
        respondedAt: string;
        error?: string;
      }>;
    }>(
      `/rfp/${rfpSubmissionId}/proposals/${proposalId}/clarifications/respond-batch`,
      {
        method: 'POST',
        body: JSON.stringify({ clarifications }),
      },
    ),
};
