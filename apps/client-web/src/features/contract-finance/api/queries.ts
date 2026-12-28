import { useQuery } from '@tanstack/react-query';
import {
  getFinanceContract,
  listFinanceContracts,
} from './finance-mock-api.js';

export const financeKeys = {
  all: ['contract-finance'] as const,
  list: () => [...financeKeys.all, 'list'] as const,
  detail: (id: string) => [...financeKeys.all, 'detail', id] as const,
};

export function useFinanceList(enabled = true) {
  return useQuery({
    queryKey: financeKeys.list(),
    queryFn: listFinanceContracts,
    enabled,
  });
}

export function useFinanceDetail(id: string) {
  return useQuery({
    queryKey: financeKeys.detail(id),
    queryFn: () => getFinanceContract(id),
    enabled: !!id,
  });
}
