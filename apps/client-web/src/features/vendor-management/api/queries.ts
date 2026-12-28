import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { VendorListParams } from './types.js';
import { vendorsApi } from './vendors-api.js';

export const vendorKeys = {
  all: ['vendors'] as const,
  list: (p: VendorListParams) => ['vendors', 'list', p] as const,
  detail: (id: string) => ['vendors', 'detail', id] as const,
  organisationNda: ['vendors', 'organisation-nda'] as const,
  categories: ['vendors', 'category-options'] as const,
};

export function useVendorCategoryOptions() {
  return useQuery({
    queryKey: vendorKeys.categories,
    queryFn: async () => {
      const first = await vendorsApi.categoryOptions(1);
      if (first.totalPages <= 1) return first.items;
      const remaining = await Promise.all(
        Array.from({ length: first.totalPages - 1 }, (_, index) =>
          vendorsApi.categoryOptions(index + 2),
        ),
      );
      return [first, ...remaining].flatMap((page) => page.items);
    },
  });
}

export function useVendorsList(params: VendorListParams) {
  return useQuery({
    queryKey: vendorKeys.list(params),
    queryFn: () => vendorsApi.list(params),
  });
}

export function useVendorDetail(id: string) {
  return useQuery({
    queryKey: vendorKeys.detail(id),
    queryFn: () => vendorsApi.get(id),
    enabled: Boolean(id),
  });
}

export function useInvalidateVendors() {
  const qc = useQueryClient();
  return () => void qc.invalidateQueries({ queryKey: vendorKeys.all });
}

export function useDeactivateVendor() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => vendorsApi.deactivate(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: vendorKeys.all });
    },
  });
}

export function useReactivateVendor() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => vendorsApi.reactivate(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: vendorKeys.all });
    },
  });
}

export function useOrganisationNda(enabled: boolean) {
  return useQuery({
    queryKey: vendorKeys.organisationNda,
    queryFn: () => vendorsApi.getOrganisationNda(),
    enabled,
  });
}

export function useUploadOrganisationNda() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: vendorsApi.uploadOrganisationNda,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: vendorKeys.organisationNda });
    },
  });
}

export function useUploadVendorNda() {
  return useMutation({
    mutationFn: vendorsApi.uploadVendorNda,
  });
}

export function useVendorNda(vendorId: string, enabled: boolean) {
  return useQuery({
    queryKey: [...vendorKeys.detail(vendorId), 'vendor-nda'] as const,
    queryFn: () => vendorsApi.getVendorNda(vendorId),
    enabled: Boolean(vendorId) && enabled,
  });
}

export function useVerifyVendorNda(vendorId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => vendorsApi.verifyVendorNda(vendorId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: vendorKeys.detail(vendorId) });
      void qc.invalidateQueries({ queryKey: vendorKeys.all });
    },
  });
}

export function useRejectVendorNda(vendorId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (rejectComments: string) =>
      vendorsApi.rejectVendorNda(vendorId, rejectComments),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: vendorKeys.detail(vendorId) });
      void qc.invalidateQueries({ queryKey: vendorKeys.all });
    },
  });
}
