export type ContractListFilters = {
  departmentIds: string[];
  vendorIds: string[];
  budgetCurrency: string;
  budgetMin: string;
  budgetMax: string;
  contractStartDate: string;
  contractEndDate: string;
};

export const EMPTY_CONTRACT_FILTERS: ContractListFilters = {
  departmentIds: [],
  vendorIds: [],
  budgetCurrency: 'USD',
  budgetMin: '',
  budgetMax: '',
  contractStartDate: '',
  contractEndDate: '',
};

export type ContractFilterOption = {
  id: string;
  label: string;
  verified?: boolean;
};

export function hasActiveContractFilters(filters: ContractListFilters): boolean {
  return countActiveContractFilters(filters) > 0;
}

/** Count of discrete filter criteria currently set (not individual multi-select chips). */
export function countActiveContractFilters(
  filters: ContractListFilters,
): number {
  let count = 0;
  if (filters.departmentIds.length > 0) count += 1;
  if (filters.vendorIds.length > 0) count += 1;
  if (filters.budgetMin.trim() !== '' || filters.budgetMax.trim() !== '') {
    count += 1;
  }
  if (filters.contractStartDate !== '') count += 1;
  if (filters.contractEndDate !== '') count += 1;
  return count;
}

/**
 * Map UI filters → list API query.
 * ponytail: multiselect → first selected label only until API accepts arrays.
 */
export function contractFiltersToApiParams(
  filters: ContractListFilters,
  options: {
    departments: ContractFilterOption[];
    vendors: ContractFilterOption[];
  },
): {
  departmentName?: string;
  organisationName?: string;
  budgetCurrency?: string;
  budgetMin?: string;
  budgetMax?: string;
  contractStartDate?: string;
  contractEndDate?: string;
} {
  const firstDeptId = filters.departmentIds[0];
  const firstVendorId = filters.vendorIds[0];
  const departmentName = firstDeptId
    ? options.departments.find((d) => d.id === firstDeptId)?.label
    : undefined;
  const organisationName = firstVendorId
    ? options.vendors.find((v) => v.id === firstVendorId)?.label
    : undefined;

  const budgetMin = filters.budgetMin.trim();
  const budgetMax = filters.budgetMax.trim();
  const hasBudget = budgetMin !== '' || budgetMax !== '';

  return {
    departmentName: departmentName || undefined,
    organisationName: organisationName || undefined,
    budgetCurrency: hasBudget ? filters.budgetCurrency || 'USD' : undefined,
    budgetMin: budgetMin || undefined,
    budgetMax: budgetMax || undefined,
    contractStartDate: filters.contractStartDate || undefined,
    contractEndDate: filters.contractEndDate || undefined,
  };
}

export function validateContractFilters(
  filters: ContractListFilters,
): string | null {
  const { budgetMin, budgetMax, contractStartDate, contractEndDate } = filters;
  const min = budgetMin.trim();
  const max = budgetMax.trim();
  if (min !== '' && !Number.isFinite(Number(min))) {
    return 'invalidBudgetMin';
  }
  if (max !== '' && !Number.isFinite(Number(max))) {
    return 'invalidBudgetMax';
  }
  if (min !== '' && max !== '' && Number(min) > Number(max)) {
    return 'budgetMinMax';
  }
  if (
    contractStartDate &&
    contractEndDate &&
    contractStartDate > contractEndDate
  ) {
    return 'dateRange';
  }
  return null;
}
