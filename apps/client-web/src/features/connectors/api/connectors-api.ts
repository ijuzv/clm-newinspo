import { clientFetch } from '../../../lib/query.js';
import type {
  CategoryCatalogResponse,
  ConnectorDetailsResponse,
  ConnectorListParams,
  ConnectorListResponse,
  CreateConnectorBody,
  MutationMessageResponse,
  TypeCatalogResponse,
  UpdateConnectorBody,
} from './types.js';

function qs(params: ConnectorListParams) {
  const q = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== '') q.set(k, String(v));
  });
  const s = q.toString();
  return s ? `?${s}` : '';
}

export const connectorsApi = {
  categories: () =>
    clientFetch<CategoryCatalogResponse>('/connectors/categories'),
  types: () => clientFetch<TypeCatalogResponse>('/connectors/types'),
  list: (params: ConnectorListParams = {}) =>
    clientFetch<ConnectorListResponse>(`/connectors${qs(params)}`),
  get: (id: string) =>
    clientFetch<ConnectorDetailsResponse>(`/connectors/${id}`),
  create: (body: CreateConnectorBody) =>
    clientFetch<MutationMessageResponse>('/connectors', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  update: (id: string, body: UpdateConnectorBody) =>
    clientFetch<MutationMessageResponse>(`/connectors/${id}`, {
      method: 'PUT',
      body: JSON.stringify(body),
    }),
  remove: (id: string) =>
    clientFetch<MutationMessageResponse>(`/connectors/${id}`, {
      method: 'DELETE',
    }),
  testEsign: (body: {
    connectorType: string;
    useHostedCredentials?: boolean;
    config?: Record<string, unknown>;
    connectorId?: string;
  }) =>
    clientFetch<{ ok: boolean }>('/connectors/esign/test', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  inFlightCount: (fromConnectorId?: string) =>
    clientFetch<{ count: number }>(
      `/connectors/esign/in-flight-count${fromConnectorId ? `?fromConnectorId=${encodeURIComponent(fromConnectorId)}` : ''}`,
    ),
  getMigration: (id: string) =>
    clientFetch<{
      total: number;
      migrated: number;
      failedIds: string[];
      status: string;
    }>(`/connectors/esign/migrations/${encodeURIComponent(id)}`),
};
