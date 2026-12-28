/** Aligns with client-api contracts.contract_status. */
export type RepositoryLifecycleStatus =
  | 'active'
  | 'expired'
  | 'suspended'
  | 'cancelled'
  | 'renewal'
  | 'amended'
  | 'upcoming';

export type RepositoryContractListItem = {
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
  lifecycleStatus: RepositoryLifecycleStatus;
  submissionRefId: string;
  hasLinked: boolean;
  requestorName?: string | null;
  createdAt?: string | null;
};

export type RepositoryLinkedItem = {
  id: string;
  reference: string;
  title: string;
  lifecycleStatus: RepositoryLifecycleStatus;
  vendorName?: string;
  department?: string | null;
  requestorName?: string | null;
  startDate: string | null;
  endDate: string | null;
  budgetAmount: number | null;
  budgetCurrency: string | null;
  submissionRefId: string;
  isLinked: true;
  parentContractId: string;
};

export type RepositoryContractDetail = RepositoryContractListItem & {
  requestorName: string | null;
  requestorEmail: string | null;
  formSubmissionCode: string | null;
  isLinked: boolean;
  parentContractId: string | null;
  linked: RepositoryLinkedItem[];
  canRenew?: boolean;
  renewalWindowDays?: number | null;
};

export type RepositoryActionResponse = {
  id: string;
  status?: string;
  parentContractId?: string;
  submissionId?: string;
  formTemplateId?: string;
  updatedAt?: string;
};
