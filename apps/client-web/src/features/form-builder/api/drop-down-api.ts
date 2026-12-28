import { clientFetch } from '../../../lib/query.js';

export type DropdownOption = {
  id: string;
  label: string;
  value: string;
  preferred?: boolean;
  /** True when the vendor NDA is Approved. Vendor options only. */
  verified?: boolean;
};

export const dropDownApi = {
  formTypes: () => clientFetch<DropdownOption[]>('/drop-down/form-types'),
  templates: (
    formType: string,
    status: 'published' | 'submitted' = 'published',
  ) =>
    clientFetch<DropdownOption[]>(
      `/drop-down/templates?form_type=${encodeURIComponent(formType)}&status=${encodeURIComponent(status)}`,
    ),
  users: () => clientFetch<DropdownOption[]>('/drop-down/users'),
  internalUsers: () =>
    clientFetch<DropdownOption[]>('/drop-down/internal-users'),
  userListWithApprovedPermission: () =>
    clientFetch<DropdownOption[]>('/drop-down/users-with-approve-permission'),
  departments: () => clientFetch<DropdownOption[]>('/drop-down/departments'),
  vendors: (rfpCategoryId?: string) =>
    clientFetch<DropdownOption[]>(
      `/drop-down/vendors${rfpCategoryId ? `?rfpCategoryId=${encodeURIComponent(rfpCategoryId)}` : ''}`,
    ),
  rfpCategories: () =>
    clientFetch<DropdownOption[]>('/drop-down/rfp-categories'),
  roles: (opts?: { scope?: 'workflow' }) => {
    const qs = opts?.scope ? `?scope=${encodeURIComponent(opts.scope)}` : '';
    return clientFetch<DropdownOption[]>(`/drop-down/roles${qs}`);
  },
  countries: () => clientFetch<DropdownOption[]>('/drop-down/countries'),
  states: (countryId: string) =>
    clientFetch<DropdownOption[]>(
      `/drop-down/states?country_id=${encodeURIComponent(countryId)}`,
    ),
  cities: (stateId: string, countryId?: string) => {
    const params = new URLSearchParams({ state_id: stateId });
    if (countryId) params.set('country_id', countryId);
    return clientFetch<DropdownOption[]>(`/drop-down/cities?${params}`);
  },
};
