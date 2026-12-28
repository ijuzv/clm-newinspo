import { useQuery } from '@tanstack/react-query';
import { documentCategoriesApi } from './document-categories-api.js';
import { proposalKeys } from './queries.js';

export function useDocumentCategories() {
  return useQuery({
    queryKey: [...proposalKeys.all, 'document-categories'],
    queryFn: () => documentCategoriesApi.list(),
    staleTime: 5 * 60_000,
  });
}
