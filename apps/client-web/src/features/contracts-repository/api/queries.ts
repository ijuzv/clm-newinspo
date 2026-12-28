import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  contractRepositoryApi,
  type RepositoryAction,
} from './contract-repository-api.js';

export const repositoryKeys = {
  all: ['contract-repository'] as const,
  list: () => [...repositoryKeys.all, 'list'] as const,
  detail: (id: string) => [...repositoryKeys.all, 'detail', id] as const,
};

export function useRepositoryList(
  params?: {
    search?: string;
    status?: string;
    tabType?: string;
    page?: number;
    pageSize?: number;
    invited?: boolean;
  },
  options?: {
    enabled?: boolean;
    staleTime?: number;
  },
) {
  return useQuery({
    queryKey: [...repositoryKeys.list(), params],
    queryFn: () =>
      contractRepositoryApi.list({
        page: params?.page ?? 1,
        pageSize: params?.pageSize ?? 50,
        search: params?.search,
        status: params?.status,
        tabType: params?.tabType,
        invited: params?.invited,
      }),
    enabled: options?.enabled ?? true,
    staleTime: options?.staleTime,
    placeholderData: (prev) => prev,
  });
}

export function useRepositoryContract(id: string) {
  return useQuery({
    queryKey: repositoryKeys.detail(id),
    queryFn: () => contractRepositoryApi.get(id),
    enabled: Boolean(id),
  });
}

export function useRepositoryAction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      action,
      comments,
    }: {
      id: string;
      action: RepositoryAction;
      comments?: string;
    }) => contractRepositoryApi.action(id, action, comments),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: repositoryKeys.all });
    },
  });
}
