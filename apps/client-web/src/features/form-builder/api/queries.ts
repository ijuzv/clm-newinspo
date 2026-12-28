import { useQuery } from '@tanstack/react-query';
import { dropDownApi } from './drop-down-api.js';
import {
  formSubmissionsApi,
  type ListFormSubmissionsParams,
} from './form-submissions-api.js';
import { formTemplatesApi } from './form-templates-api.js';
import type { ListFormTemplatesParams } from './form-templates-api.js';
import { resolvePublishedContractTemplateId } from '../../contract-management/lib/resolve-published-contract-template.js';

export const formTemplateKeys = {
  all: ['form-templates'] as const,
  list: (params: ListFormTemplatesParams = {}) =>
    [...formTemplateKeys.all, 'list', params] as const,
  detail: (id: string) => [...formTemplateKeys.all, 'detail', id] as const,
};

export const dropDownKeys = {
  formTypes: ['drop-down', 'form-types'] as const,
  users: ['drop-down', 'users'] as const,
  internalUsers: ['drop-down', 'internal-users'] as const,
  departments: ['drop-down', 'departments'] as const,
  vendors: ['drop-down', 'vendors'] as const,
  rfpCategories: ['drop-down', 'rfp-categories'] as const,
  roles: ['drop-down', 'roles'] as const,
  countries: ['drop-down', 'countries'] as const,
  states: (countryId: string) => ['drop-down', 'states', countryId] as const,
  cities: (stateId: string, countryId?: string) =>
    ['drop-down', 'cities', stateId, countryId ?? ''] as const,
  templates: (formType: string, status?: 'published' | 'submitted') =>
    ['drop-down', 'templates', formType, status ?? 'published'] as const,
  publishedContractTemplate: [
    'drop-down',
    'published-contract-template',
  ] as const,
};

export function useFormTemplatesList(params: ListFormTemplatesParams = {}) {
  return useQuery({
    queryKey: formTemplateKeys.list(params),
    queryFn: () => formTemplatesApi.list(params),
    placeholderData: (prev) => prev,
  });
}

export function useFormTemplate(id: string) {
  return useQuery({
    queryKey: formTemplateKeys.detail(id),
    queryFn: () => formTemplatesApi.get(id),
    enabled: Boolean(id),
  });
}

export function useFormTypesDropdown() {
  return useQuery({
    queryKey: dropDownKeys.formTypes,
    queryFn: () => dropDownApi.formTypes(),
  });
}

export function useUsersDropdown(enabled = true) {
  return useQuery({
    queryKey: dropDownKeys.users,
    queryFn: () => dropDownApi.users(),
    enabled,
    staleTime: 60_000,
  });
}

export function useInternalUsersDropdown(enabled = true) {
  return useQuery({
    queryKey: dropDownKeys.internalUsers,
    queryFn: () => dropDownApi.internalUsers(),
    enabled,
    staleTime: 60_000,
  });
}

export function useDepartmentsDropdown(enabled = true) {
  return useQuery({
    queryKey: dropDownKeys.departments,
    queryFn: () => dropDownApi.departments(),
    enabled,
    staleTime: 60_000,
  });
}

export function useVendorsDropdown(enabled = true, rfpCategoryId?: string) {
  return useQuery({
    queryKey: [...dropDownKeys.vendors, rfpCategoryId ?? ''],
    queryFn: () => dropDownApi.vendors(rfpCategoryId),
    enabled,
    staleTime: rfpCategoryId ? 0 : 60_000,
  });
}

export function useRfpCategoriesDropdown() {
  return useQuery({
    queryKey: dropDownKeys.rfpCategories,
    queryFn: () => dropDownApi.rfpCategories(),
    staleTime: 0,
  });
}

export function useRolesDropdown(enabled = true) {
  return useQuery({
    queryKey: dropDownKeys.roles,
    queryFn: () => dropDownApi.roles(),
    enabled,
    staleTime: 60_000,
  });
}

export function useTemplatesDropdown(formType: string, enabled = true) {
  return useQuery({
    queryKey: dropDownKeys.templates(formType),
    queryFn: () => dropDownApi.templates(formType),
    enabled: enabled && Boolean(formType.trim()),
    staleTime: 60_000,
  });
}

export function useCountriesDropdown(enabled = true) {
  return useQuery({
    queryKey: dropDownKeys.countries,
    queryFn: () => dropDownApi.countries(),
    enabled,
    staleTime: 60_000,
  });
}

export function useStatesDropdown(countryId: string, enabled = true) {
  return useQuery({
    queryKey: dropDownKeys.states(countryId),
    queryFn: () => dropDownApi.states(countryId),
    enabled: enabled && Boolean(countryId.trim()),
    staleTime: 60_000,
  });
}

export function useCitiesDropdown(
  stateId: string,
  countryId?: string,
  enabled = true,
) {
  return useQuery({
    queryKey: dropDownKeys.cities(stateId, countryId),
    queryFn: () => dropDownApi.cities(stateId, countryId),
    enabled: enabled && Boolean(stateId.trim()),
    staleTime: 60_000,
  });
}

export const formSubmissionKeys = {
  all: ['form-submissions'] as const,
  list: (params: ListFormSubmissionsParams) =>
    [...formSubmissionKeys.all, 'list', params] as const,
  detail: (id: string) => [...formSubmissionKeys.all, 'detail', id] as const,
  rfpContext: (rfpId: string) =>
    [...formSubmissionKeys.all, 'rfp-context', rfpId] as const,
};

export function useFormSubmissionsList(
  params: ListFormSubmissionsParams,
  enabled = true,
) {
  return useQuery({
    queryKey: formSubmissionKeys.list(params),
    queryFn: () => formSubmissionsApi.list(params),
    enabled,
    // Keep previous page totals while offset changes — avoids clamp→page 1 glitch.
    placeholderData: (prev) => prev,
    refetchOnMount: 'always',
  });
}

export function useFormSubmission(id: string, enabled = true) {
  return useQuery({
    queryKey: formSubmissionKeys.detail(id),
    queryFn: () => formSubmissionsApi.getById(id),
    enabled: enabled && Boolean(id),
  });
}

export function useRfpContractContext(rfpId: string, enabled = true) {
  return useQuery({
    queryKey: formSubmissionKeys.rfpContext(rfpId),
    queryFn: () => formSubmissionsApi.getRfpContractContext(rfpId),
    enabled: enabled && Boolean(rfpId),
    retry: false,
  });
}

export function usePublishedContractTemplate(enabled = true) {
  return useQuery({
    queryKey: dropDownKeys.publishedContractTemplate,
    queryFn: () => resolvePublishedContractTemplateId(),
    enabled,
    staleTime: 60_000,
  });
}
