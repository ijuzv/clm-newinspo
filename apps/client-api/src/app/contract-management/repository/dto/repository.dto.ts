import type { ContractRepositoryStatus } from '../../common/contract-status.js';

export type RepositoryListItemDto = {
  id: string;
  reference: string;
  title: string;
  vendorName: string;
  vendorCode: string;
  department: string | null;
  budgetAmount: number | null;
  budgetCurrency: string | null;
  startDate: string | null;
  endDate: string | null;
  lifecycleStatus: ContractRepositoryStatus;
  submissionRefId: string;
  hasLinked: boolean;
  requestorName: string | null;
  createdAt: string | null;
};

export type RepositoryLinkedItemDto = {
  id: string;
  reference: string;
  title: string;
  lifecycleStatus: ContractRepositoryStatus;
  vendorName: string;
  department: string | null;
  requestorName: string | null;
  startDate: string | null;
  endDate: string | null;
  budgetAmount: number | null;
  budgetCurrency: string | null;
  submissionRefId: string;
  isLinked: true;
  parentContractId: string;
};

export type RepositoryDetailDto = RepositoryListItemDto & {
  requestorName: string | null;
  requestorEmail: string | null;
  formSubmissionCode: string | null;
  /** True when this payload is a linked row (child detail). */
  isLinked: boolean;
  parentContractId: string | null;
  linked: RepositoryLinkedItemDto[];
  /** Server-computed renew eligibility (status + trigger window + open renewal). */
  canRenew: boolean;
  /** Active contract_renewal trigger offsetDays, when configured. */
  renewalWindowDays: number | null;
};

export type RepositoryAction = 'renew' | 'suspend' | 'amend';

export type RepositoryActionBodyDto = {
  action: RepositoryAction;
  comments?: string;
};

export type RepositoryActionResponseDto = {
  id: string;
  status?: string;
  parentContractId?: string;
  submissionId?: string;
  formTemplateId?: string;
  updatedAt?: string;
};
