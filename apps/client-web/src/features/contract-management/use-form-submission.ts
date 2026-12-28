import { useQuery } from '@tanstack/react-query';
import type { ContractDetailTabType } from '../../lib/common/constants.js';
import { formDetailApi } from './api/form-detail-api.js';
import { hasProcessingSupportingDocuments } from './lib/supporting-document-notice.js';

export const formDetailKeys = {
  all: ['form-detail'] as const,
  detail: (id: string, tabType: string | undefined) =>
    [...formDetailKeys.all, 'detail', id, tabType ?? 'default'] as const,
};

const PROCESSING_POLL_MS = 5_000;

/** Loads contract detail from `GET /api/form-detail/:id?tabType=...`. */
export function useFormSubmission(id: string, tabType?: ContractDetailTabType) {
  return useQuery({
    queryKey: formDetailKeys.detail(id, tabType),
    queryFn: () => formDetailApi.getById(id, tabType),
    enabled: Boolean(id),
    refetchInterval: (query) =>
      hasProcessingSupportingDocuments(query.state.data?.aiSummary?.supportingDocuments)
        ? PROCESSING_POLL_MS
        : false,
  });
}
