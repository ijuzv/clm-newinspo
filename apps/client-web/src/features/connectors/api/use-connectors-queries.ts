import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { connectorsApi } from './connectors-api.js';
import type { CreateConnectorBody, UpdateConnectorBody } from './types.js';

const KEY = ['connectors'] as const;

export function useConnectorsQuery(params?: {
  search?: string;
  category?: string;
  active?: boolean;
}) {
  return useQuery({
    queryKey: [...KEY, 'list', params],
    queryFn: () =>
      connectorsApi.list({
        limit: 100,
        active: params?.active ?? true,
        search: params?.search,
        category: params?.category,
      }),
  });
}

export function useConnectorCatalog() {
  const categories = useQuery({
    queryKey: [...KEY, 'categories'],
    queryFn: () => connectorsApi.categories(),
  });
  const types = useQuery({
    queryKey: [...KEY, 'types'],
    queryFn: () => connectorsApi.types(),
  });
  return {
    categories: categories.data?.data ?? [],
    types: types.data?.data ?? [],
    isLoading: categories.isLoading || types.isLoading,
  };
}

export function useConnectorMutations() {
  const qc = useQueryClient();
  const invalidate = () => qc.invalidateQueries({ queryKey: KEY });

  const create = useMutation({
    mutationFn: (body: CreateConnectorBody) => connectorsApi.create(body),
    onSuccess: invalidate,
  });
  const update = useMutation({
    mutationFn: ({ id, body }: { id: string; body: UpdateConnectorBody }) =>
      connectorsApi.update(id, body),
    onSuccess: invalidate,
  });
  const remove = useMutation({
    mutationFn: (id: string) => connectorsApi.remove(id),
    onSuccess: invalidate,
  });

  return { create, update, remove };
}
