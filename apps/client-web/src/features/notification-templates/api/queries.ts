import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { notificationTemplatesApi } from './notification-templates-api.js';
import type {
  CreateNotificationTemplateBody,
  TemplateListParams,
  UpdateNotificationTemplateBody,
} from './types.js';

export const ntKeys = {
  all: ['notification-templates'] as const,
  types: (opts?: { excludeUsed?: boolean; keepTypeId?: string }) =>
    [...ntKeys.all, 'types', opts ?? {}] as const,
  list: (p: TemplateListParams) => [...ntKeys.all, 'list', p] as const,
  detail: (id: string) => [...ntKeys.all, 'detail', id] as const,
};

export function useTemplateTypes(options?: {
  excludeUsed?: boolean;
  keepTypeId?: string;
}) {
  return useQuery({
    queryKey: ntKeys.types(options),
    queryFn: () => notificationTemplatesApi.types.dropdown(options),
    select: (res) => res.data,
  });
}

export function useTemplatesList(params: TemplateListParams) {
  return useQuery({
    queryKey: ntKeys.list(params),
    queryFn: () => notificationTemplatesApi.list(params),
    placeholderData: (prev) => prev,
  });
}

export function useTemplateDetails(id: string | undefined) {
  return useQuery({
    queryKey: id ? ntKeys.detail(id) : [...ntKeys.all, 'detail', 'none'],
    queryFn: () => notificationTemplatesApi.get(id!),
    enabled: Boolean(id),
    select: (res) => res.data,
  });
}

export function useInvalidateNotificationTemplates() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: ntKeys.all });
}

export function useCreateTemplate() {
  const invalidate = useInvalidateNotificationTemplates();
  return useMutation({
    mutationFn: (body: CreateNotificationTemplateBody) =>
      notificationTemplatesApi.create(body),
    onSuccess: () => void invalidate(),
  });
}

export function useUpdateTemplate() {
  const invalidate = useInvalidateNotificationTemplates();
  return useMutation({
    mutationFn: ({
      id,
      body,
    }: {
      id: string;
      body: UpdateNotificationTemplateBody;
    }) => notificationTemplatesApi.update(id, body),
    onSuccess: () => void invalidate(),
  });
}

export function useDeleteTemplate() {
  const invalidate = useInvalidateNotificationTemplates();
  return useMutation({
    mutationFn: (id: string) => notificationTemplatesApi.remove(id),
    onSuccess: () => void invalidate(),
  });
}
