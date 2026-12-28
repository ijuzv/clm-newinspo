import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createFeedbackRequest,
  listPendingPrompts,
  listVendorFeedbackDashboard,
  resolveReviewerKey,
  submitVendorFeedback,
} from './feedback-mock-api.js';
import type {
  CreateFeedbackRequestInput,
  SubmitFeedbackInput,
} from '../lib/types.js';

export const vendorFeedbackKeys = {
  all: ['vendor-feedback'] as const,
  dashboard: () => [...vendorFeedbackKeys.all, 'dashboard'] as const,
  pending: (profileId: string, email: string) =>
    [...vendorFeedbackKeys.all, 'pending', profileId, email] as const,
};

export function useVendorFeedbackDashboard(enabled = true) {
  return useQuery({
    queryKey: vendorFeedbackKeys.dashboard(),
    queryFn: listVendorFeedbackDashboard,
    enabled,
  });
}

export function usePendingFeedbackPrompts(profileId: string, email: string) {
  return useQuery({
    queryKey: vendorFeedbackKeys.pending(profileId, email),
    queryFn: () => listPendingPrompts(profileId, email),
    enabled: !!profileId || !!email,
    refetchInterval: 30_000,
  });
}

export function useCreateFeedbackRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateFeedbackRequestInput) =>
      createFeedbackRequest(body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: vendorFeedbackKeys.all });
    },
  });
}

export function useSubmitVendorFeedback() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: SubmitFeedbackInput) => submitVendorFeedback(body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: vendorFeedbackKeys.all });
    },
  });
}

export { resolveReviewerKey };
