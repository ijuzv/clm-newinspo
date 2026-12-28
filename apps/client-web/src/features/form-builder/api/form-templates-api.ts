import { clientFetch } from '../../../lib/query.js';
import type {
  FormTemplateListItem,
  FormTemplateListStatus,
  GetFormTemplateResult,
  SaveFormTemplateBody,
  SaveFormTemplateResult,
} from './types.js';

export type ListFormTemplatesParams = {
  status?: FormTemplateListStatus;
  page?: number;
  limit?: number;
};

export type ListFormTemplatesResult = {
  data: FormTemplateListItem[];
  total: number;
  page: number;
  limit: number;
};

function toQuery(params: ListFormTemplatesParams): string {
  const qs = new URLSearchParams();
  if (params.status) qs.set('status', params.status);
  if (params.page != null) qs.set('page', String(params.page));
  if (params.limit != null) qs.set('limit', String(params.limit));
  const s = qs.toString();
  return s ? `?${s}` : '';
}

export const formTemplatesApi = {
  list: (params: ListFormTemplatesParams = {}) =>
    clientFetch<ListFormTemplatesResult>(`/form-templates${toQuery(params)}`),

  get: (id: string) =>
    clientFetch<GetFormTemplateResult>(`/form-templates/${id}`),

  create: (body: SaveFormTemplateBody) =>
    clientFetch<SaveFormTemplateResult>('/form-templates', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  update: (id: string, body: SaveFormTemplateBody) =>
    clientFetch<SaveFormTemplateResult>(`/form-templates/${id}`, {
      method: 'PUT',
      body: JSON.stringify(body),
    }),

  remove: (id: string) =>
    clientFetch<{ id: string; message: string }>(`/form-templates/${id}`, {
      method: 'DELETE',
    }),

  reactivate: (id: string) =>
    clientFetch<SaveFormTemplateResult>(`/form-templates/${id}/reactivate`, {
      method: 'POST',
    }),

  copy: (id: string) =>
    clientFetch<SaveFormTemplateResult>(`/form-templates/${id}/copy`, {
      method: 'POST',
    }),
};
