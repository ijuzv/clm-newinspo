import { clientFetch } from '../../../lib/query.js';
import type {
  MutationStatusResponse,
  OrganisationNda,
  OrganisationNdaUploadBody,
  Paginated,
  VendorDetail,
  VendorListItem,
  VendorListParams,
  NdaVerification,
  VendorNda,
  VendorWriteBody,
} from './types.js';

function qs(params: VendorListParams) {
  const q = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== '') q.set(k, String(v));
  });
  const s = q.toString();
  return s ? `?${s}` : '';
}

export const vendorsApi = {
  categoryOptions: (page: number) =>
    clientFetch<Paginated<{ id: string; name: string }>>(
      `/vendors/category-options?page=${page}&pageSize=100`,
    ),
  list: (params: VendorListParams) =>
    clientFetch<Paginated<VendorListItem>>(`/vendors${qs(params)}`),
  get: (id: string) => clientFetch<VendorDetail>(`/vendors/${id}`),
  create: (body: VendorWriteBody) =>
    clientFetch<MutationStatusResponse>('/vendors', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  update: (id: string, body: Partial<VendorWriteBody>) =>
    clientFetch<MutationStatusResponse>(`/vendors/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  deactivate: (id: string) =>
    clientFetch<MutationStatusResponse>(`/vendors/${id}`, {
      method: 'DELETE',
    }),
  reactivate: (id: string) =>
    clientFetch<MutationStatusResponse>(`/vendors/${id}/reactivate`, {
      method: 'POST',
    }),
  getOrganisationNda: async () => {
    const res = await clientFetch<{ nda: OrganisationNda | null }>(
      '/vendors/organisation-nda',
    );
    return res.nda;
  },
  uploadOrganisationNda: (body: OrganisationNdaUploadBody) =>
    clientFetch<OrganisationNda>('/vendors/organisation-nda', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  uploadVendorNda: (body: OrganisationNdaUploadBody) =>
    clientFetch<VendorNda>('/vendors/vendor-nda', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  getVendorNda: async (vendorId: string) => {
    const res = await clientFetch<{ nda: VendorNda | null }>(
      `/vendors/${vendorId}/vendor-nda`,
    );
    return res.nda;
  },
  verifyVendorNda: (vendorId: string) =>
    clientFetch<{ id: string; verified: NdaVerification }>(
      `/vendors/${vendorId}/verify-nda`,
      { method: 'POST' },
    ),
  rejectVendorNda: (vendorId: string, rejectComments: string) =>
    clientFetch<{ id: string; verified: NdaVerification }>(
      `/vendors/${vendorId}/reject-nda`,
      {
        method: 'POST',
        body: JSON.stringify({ rejectComments }),
      },
    ),
};
