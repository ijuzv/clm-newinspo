import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  rfpFormApi,
  type GetRfpFormResult,
  type RfpListApiParams,
} from './rfp-form-api.js';
import {
  proposalEvaluationApi,
  type ProposalEvaluationActionBody,
} from './proposal-evaluation-api.js';
import type { CreateRfpBody } from '../lib/types.js';
import type { RfpListTab } from '../lib/rfp-list-tabs.js';

export const rfpKeys = {
  all: ['rfp-management'] as const,
  list: (params?: RfpListApiParams) =>
    [...rfpKeys.all, 'list', params ?? {}] as const,
  detail: (id: string, tabType?: string) =>
    [...rfpKeys.all, 'detail', id, tabType ?? 'base'] as const,
  proposals: (id: string) => [...rfpKeys.all, 'proposals', id] as const,
  evaluationComparison: (id: string, tabType?: string) =>
    [...rfpKeys.all, 'evaluation-comparison', id, tabType ?? 'base'] as const,
  proposalDetail: (rfpId: string, proposalId: string, tabType?: string) =>
    [
      ...rfpKeys.all,
      'proposal-detail',
      rfpId,
      proposalId,
      tabType ?? 'base',
    ] as const,
};

export const proposalKeys = {
  all: ['proposals'] as const,
  list: (rfpId?: string) =>
    [...proposalKeys.all, 'list', rfpId ?? 'all'] as const,
};

export function useRfpList(params: RfpListApiParams, enabled = true) {
  return useQuery({
    queryKey: rfpKeys.list(params),
    queryFn: () => rfpFormApi.list(params),
    enabled: enabled && !!params.tabType,
    placeholderData: (prev) => prev,
  });
}

/** Base RFP form payload (GET /rfp/:id) — used by lifecycle sim detail page. */
export function useRfpDetail(id: string) {
  return useQuery({
    queryKey: rfpKeys.detail(id, 'base'),
    queryFn: (): Promise<GetRfpFormResult> => rfpFormApi.getById(id),
    enabled: !!id,
  });
}

export function useRfpFormDetail(
  id: string,
  tabType?: RfpListTab,
  enabled = true,
) {
  return useQuery({
    queryKey: rfpKeys.detail(id, tabType),
    queryFn: () => rfpFormApi.getDetail(id, tabType),
    enabled: enabled && !!id,
  });
}

export function useEvaluationComparison(
  rfpId: string,
  tabType: RfpListTab | undefined,
  enabled = false,
) {
  return useQuery({
    queryKey: rfpKeys.evaluationComparison(rfpId, tabType),
    queryFn: () => rfpFormApi.getEvaluationComparison(rfpId, tabType),
    enabled: enabled && !!rfpId,
  });
}

export function useRfpProposalDetail(
  rfpId: string,
  proposalId: string,
  tabType?: RfpListTab,
  enabled = true,
) {
  return useQuery({
    queryKey: rfpKeys.proposalDetail(rfpId, proposalId, tabType),
    queryFn: () => rfpFormApi.getProposalDetail(rfpId, proposalId, tabType),
    enabled: enabled && !!rfpId && !!proposalId,
    refetchInterval: (query) =>
      query.state.data?.aiReport?.status === 'pending' ? 5000 : false,
  });
}

export function useProposalEvaluationAction(rfpId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: ProposalEvaluationActionBody) =>
      proposalEvaluationApi.act(rfpId, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: rfpKeys.all });
    },
  });
}

export function useExtendRfpDeadline(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (submissionDeadline: string) =>
      rfpFormApi.extendDeadline(id, submissionDeadline),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: rfpKeys.all });
      void qc.invalidateQueries({ queryKey: rfpKeys.detail(id) });
    },
  });
}

export function useCancelRfp(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { type: string; comments: string; tabType: string }) =>
      rfpFormApi.cancel(id, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: rfpKeys.all });
    },
  });
}

export function useEscalateFinalAward(rfpId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (comment: string) =>
      rfpFormApi.escalateFinalAward(rfpId, { comment: comment.trim() }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: rfpKeys.all });
    },
  });
}

export function useStartEvaluation(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => rfpFormApi.startEvaluation(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: rfpKeys.all });
    },
  });
}

export function useInviteVendors(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { type: string; submissionDeadline?: string }) =>
      rfpFormApi.inviteVendors(id, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: rfpKeys.all });
    },
  });
}

export function useCreateRfp() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (_body: CreateRfpBody): Promise<{ id: string }> => {
      throw new Error('Use the RFP form to create requests.');
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: rfpKeys.all });
    },
  });
}
