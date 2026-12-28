import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { proposalsApi } from './proposals-api.js';
import { proposalClarificationsApi } from './proposals-clarifications-api.js';
import type { CreateProposalBody, ProposalListParams, SaveProposalBody } from './types.js';
import { rfpKeys } from '../../rfp-management/api/queries.js';

export const proposalKeys = {
  all: ['proposals'] as const,
  list: (rfpSubmissionId?: string, invited?: boolean) =>
    [...proposalKeys.all, 'list', rfpSubmissionId ?? 'all', invited ?? false] as const,
  openRfp: (rfpSubmissionId: string) =>
    [...proposalKeys.all, 'open-rfp', rfpSubmissionId] as const,
  detail: (id: string) => [...proposalKeys.all, 'detail', id] as const,
  clarifications: (rfpSubmissionId: string, proposalId?: string) =>
    [
      ...proposalKeys.all,
      'clarifications',
      rfpSubmissionId,
      proposalId ?? 'all',
    ] as const,
  proposalClarifications: (rfpId: string, proposalId: string, tabType?: string) =>
    [
      ...proposalKeys.all,
      'proposal-clarifications',
      rfpId,
      proposalId,
      tabType ?? 'none',
    ] as const,
  rfpProposalClarifications: (rfpId: string) =>
    [...proposalKeys.all, 'rfp-proposal-clarifications', rfpId] as const,
};

export function useOpenVendorRfp(rfpSubmissionId: string, enabled = true) {
  return useQuery({
    queryKey: proposalKeys.openRfp(rfpSubmissionId),
    queryFn: () => proposalsApi.openRfp(rfpSubmissionId),
    enabled: enabled && Boolean(rfpSubmissionId),
  });
}

export function useDeclineRfpInvitation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ rfpSubmissionId, reason }: { rfpSubmissionId: string; reason: string }) =>
      proposalsApi.declineRfp(rfpSubmissionId, reason),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: proposalKeys.all });
    },
  });
}

export function useWithdrawProposal() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      proposalsApi.withdraw(id, reason),
    onSuccess: (saved) => {
      void qc.invalidateQueries({ queryKey: proposalKeys.all });
      void qc.invalidateQueries({ queryKey: proposalKeys.detail(saved.id) });
    },
  });
}

export function useProposalList(
  rfpSubmissionId?: string,
  enabled = true,
  invited = false,
  paging?: ProposalListParams,
) {
  return useQuery({
    queryKey: [...proposalKeys.list(rfpSubmissionId, invited), paging ?? 'all'],
    queryFn: () => proposalsApi.list(rfpSubmissionId, invited, paging),
    enabled,
    placeholderData: paging ? keepPreviousData : undefined,
  });
}

export function useProposalDetail(id: string) {
  return useQuery({
    queryKey: proposalKeys.detail(id),
    queryFn: () => proposalsApi.get(id),
    enabled: Boolean(id),
  });
}

export function useCreateProposal() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateProposalBody) => proposalsApi.create(body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: proposalKeys.all });
    },
  });
}

export function useSaveProposal() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: SaveProposalBody }) =>
      proposalsApi.save(id, body),
    onSuccess: (saved) => {
      void qc.invalidateQueries({ queryKey: proposalKeys.all });
      void qc.invalidateQueries({ queryKey: proposalKeys.detail(saved.id) });
    },
  });
}

export function useResubmitProposal() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: SaveProposalBody }) =>
      proposalsApi.resubmit(id, body),
    onSuccess: (saved) => {
      void qc.invalidateQueries({ queryKey: proposalKeys.all });
      void qc.invalidateQueries({ queryKey: proposalKeys.detail(saved.id) });
    },
  });
}

export function useProposalClarifications(
  rfpSubmissionId: string,
  options?: { enabled?: boolean; vendorId?: string | null },
) {
  const vendorId = options?.vendorId ?? undefined;
  return useQuery({
    queryKey: proposalKeys.clarifications(rfpSubmissionId, vendorId),
    queryFn: () => proposalClarificationsApi.list(rfpSubmissionId, vendorId),
    enabled: options?.enabled ?? Boolean(rfpSubmissionId),
  });
}

export function useRfpProposalClarifications(
  rfpSubmissionId: string,
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: proposalKeys.rfpProposalClarifications(rfpSubmissionId),
    queryFn: () => proposalClarificationsApi.listForRfp(rfpSubmissionId),
    enabled: options?.enabled ?? Boolean(rfpSubmissionId),
  });
}

export function useProposalClarificationsForProposal(
  rfpSubmissionId: string,
  proposalId: string,
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: proposalKeys.proposalClarifications(rfpSubmissionId, proposalId),
    queryFn: () =>
      proposalClarificationsApi.listForProposal(rfpSubmissionId, proposalId),
    enabled: options?.enabled ?? Boolean(rfpSubmissionId && proposalId),
  });
}

/** GET /rfp/:rfpId/proposals/:proposalId/clarifications — same hook shape as useProposalClarifications. */
export function useProposalScopedClarifications(
  rfpSubmissionId: string,
  proposalId: string,
  enabled = true,
  tabType?: string,
) {
  return useQuery({
    queryKey: proposalKeys.proposalClarifications(
      rfpSubmissionId,
      proposalId,
      tabType,
    ),
    queryFn: () =>
      proposalClarificationsApi.listForProposal(
        rfpSubmissionId,
        proposalId,
        tabType,
      ),
    enabled: enabled && Boolean(rfpSubmissionId && proposalId),
  });
}

export function useCombinedClarifications(
  rfpSubmissionId: string,
  proposalId: string,
  options?: { enabled?: boolean; vendorId?: string | null },
) {
  const enabled = options?.enabled ?? Boolean(rfpSubmissionId && proposalId);
  const vendorId = options?.vendorId ?? undefined;

  const vendorQuestions = useProposalClarifications(rfpSubmissionId, {
    enabled: enabled && Boolean(rfpSubmissionId && vendorId),
    vendorId,
  });

  const proposalClarifications = useProposalClarificationsForProposal(
    rfpSubmissionId,
    proposalId,
    { enabled },
  );

  return {
    vendorQuestions: vendorQuestions.data?.items ?? [],
    proposalClarifications: proposalClarifications.data?.items ?? [],
    isLoading: vendorQuestions.isLoading || proposalClarifications.isLoading,
    error: vendorQuestions.error || proposalClarifications.error,
  };
}

type ClarificationDocPayload = {
  fileKey: string;
  originalFileName: string;
  fileType: string;
  sizeInBytes: number;
  categoryId?: string;
  description?: string;
};

export function useCreateProposalClarification() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      rfpSubmissionId,
      subject,
      message,
      categoryId,
      documents,
    }: {
      rfpSubmissionId: string;
      subject: string;
      message: string;
      categoryId: string;
      documents?: ClarificationDocPayload[];
    }) =>
      proposalClarificationsApi.create(rfpSubmissionId, {
        subject,
        message,
        categoryId,
        documents,
      }),
    onSuccess: (_data, variables) => {
      void qc.invalidateQueries({
        queryKey: [
          ...proposalKeys.all,
          'clarifications',
          variables.rfpSubmissionId,
        ],
      });
    },
  });
}

export function useRespondProposalClarification() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      rfpSubmissionId,
      clarificationId,
      message,
      documents,
    }: {
      rfpSubmissionId: string;
      clarificationId: string;
      message: string;
      documents?: ClarificationDocPayload[];
      proposalId?: string;
    }) =>
      proposalClarificationsApi.respond(rfpSubmissionId, clarificationId, {
        message,
        documents,
      }),
    onSuccess: (_data, variables) => {
      void qc.invalidateQueries({
        queryKey: [
          ...proposalKeys.all,
          'clarifications',
          variables.rfpSubmissionId,
        ],
      });
      if (variables.proposalId) {
        void qc.invalidateQueries({
          queryKey: proposalKeys.proposalClarifications(
            variables.rfpSubmissionId,
            variables.proposalId,
          ),
        });
      }
      // Vendor invitation / proposals tables read open/closed counts from RFP detail.
      void qc.invalidateQueries({ queryKey: rfpKeys.all });
    },
  });
}

export function useRespondProposalClarificationsBatch() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      rfpSubmissionId,
      proposalId,
      clarifications,
    }: {
      rfpSubmissionId: string;
      proposalId: string;
      clarifications: Array<{
        clarificationId: string;
        vendorResponse: string;
        documents?: ClarificationDocPayload[];
      }>;
    }) =>
      proposalClarificationsApi.respondBatch(
        rfpSubmissionId,
        proposalId,
        clarifications,
      ),
    onSuccess: (_data, variables) => {
      void qc.invalidateQueries({
        queryKey: proposalKeys.clarifications(variables.rfpSubmissionId),
      });
      void qc.invalidateQueries({
        queryKey: proposalKeys.rfpProposalClarifications(
          variables.rfpSubmissionId,
        ),
      });
      void qc.invalidateQueries({
        queryKey: proposalKeys.detail(variables.proposalId),
      });
    },
  });
}
