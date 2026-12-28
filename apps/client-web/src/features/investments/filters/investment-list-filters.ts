export type InvestmentListFilters = {
  type: string;
  status: string;
  provider: string;
  currency: string;
  investmentDate: string;
  maturityDate: string;
};

export const EMPTY_INVESTMENT_FILTERS: InvestmentListFilters = {
  type: '',
  status: '',
  provider: '',
  currency: '',
  investmentDate: '',
  maturityDate: '',
};

export function hasActiveInvestmentFilters(
  filters: InvestmentListFilters,
): boolean {
  return countActiveInvestmentFilters(filters) > 0;
}

export function countActiveInvestmentFilters(
  filters: InvestmentListFilters,
): number {
  return Object.values(filters).filter((v) => Boolean(v)).length;
}

export function validateInvestmentFilters(
  filters: InvestmentListFilters,
): string | null {
  if (
    filters.investmentDate &&
    filters.maturityDate &&
    filters.investmentDate > filters.maturityDate
  ) {
    return 'dateRange';
  }
  return null;
}
