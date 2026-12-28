import { clientFetch } from '../../../lib/query.js';
import type {
  CreateNotificationTemplateBody,
  MutationMessageResponse,
  NotificationTemplateDetailsResponse,
  NotificationTemplateListResponse,
  NotificationTemplateTypeDropdownResponse,
  TemplateListParams,
  UpdateNotificationTemplateBody,
} from './types.js';

function qs(params: TemplateListParams) {
  const q = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== '') q.set(k, String(v));
  });
  const s = q.toString();
  return s ? `?${s}` : '';
}

export const notificationTemplatesApi = {
  types: {
    dropdown: (params?: { excludeUsed?: boolean; keepTypeId?: string }) => {
      const q = new URLSearchParams();
      if (params?.excludeUsed) q.set('excludeUsed', 'true');
      if (params?.keepTypeId) q.set('keepTypeId', params.keepTypeId);
      const s = q.toString();
      return clientFetch<NotificationTemplateTypeDropdownResponse>(
        `/notification-template-type/dropdown${s ? `?${s}` : ''}`,
      );
    },
  },
  list: (params: TemplateListParams) =>
    clientFetch<NotificationTemplateListResponse>(
      `/notification-template/list${qs(params)}`,
    ),
  get: (id: string) =>
    clientFetch<NotificationTemplateDetailsResponse>(
      `/notification-template/details/${id}`,
    ),
  create: (body: CreateNotificationTemplateBody) =>
    clientFetch<MutationMessageResponse>('/notification-template', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  update: (id: string, body: UpdateNotificationTemplateBody) =>
    clientFetch<MutationMessageResponse>(`/notification-template/${id}`, {
      method: 'PUT',
      body: JSON.stringify(body),
    }),
  remove: (id: string) =>
    clientFetch<MutationMessageResponse>(`/notification-template/${id}`, {
      method: 'DELETE',
    }),
};
