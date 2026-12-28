export type DashboardRangeDays = 7 | 30 | 90 | 365;

export type DashboardCurrencyAmountDto = {
  currency: string | null;
  amount: number;
  count: number;
};

export type DashboardKpisDto = {
  totalVendors: number;
  pendingApprovals: number;
  expiringContracts: number;
  drafts: number;
  inFlight: number;
  referback: number;
  esignInitiated: number;
  executed: number;
  rejected: number;
  submissionsInRange: number;
  repositoryContracts: number;
  slaOverdue: number;
  contractsSlaOverdue: number;
  rfpSlaOverdue: number;
  users: number;
  departments: number;
  publishedForms: number;
  publishedWorkflows: number;
  notificationTemplates: number;
  connectors: number;
  budgetInRange: number;
  budgetInRangeByCurrency: DashboardCurrencyAmountDto[];
  upcomingRenewals: number;
};

export type DashboardStatusBucketDto = {
  status: string;
  count: number;
};

export type DashboardBottleneckDto = {
  levelOrder: number;
  levelLabel: string;
  avgDays: number;
  count: number;
};

export type DashboardActivityItemDto = {
  id: string;
  type: string;
  title: string;
  at: string;
};

export type DashboardContractRowDto = {
  id: string;
  title: string;
  vendorName: string;
  status: string;
  createdAt: string;
};

export type DashboardRenewalRowDto = {
  id: string;
  title: string;
  vendorName: string;
  endDate: string;
};

export type DashboardNamedCountDto = {
  label: string;
  count: number;
};

export type DashboardNamedValueDto = {
  label: string;
  value: number;
};

export type DashboardMonthPointDto = {
  month: string;
  count: number;
  value: number;
};

export type DashboardRepositoryDto = {
  total: number;
  active: number;
  expired: number;
  upcoming: number;
  endingSoon: number;
  totalValue: number;
  avgValue: number;
  vendorCount: number;
  departmentCount: number;
  status: DashboardNamedCountDto[];
  byDepartment: DashboardNamedCountDto[];
  byVendorCount: DashboardNamedCountDto[];
  byVendorValue: DashboardNamedValueDto[];
  monthly: DashboardMonthPointDto[];
  endingSoonRows: DashboardRenewalRowDto[];
};

/** Grouped by record id; `label` kept for existing consumers. */
export type DashboardGroupedCountDto = DashboardNamedCountDto & {
  id: string | null;
  code: string | null;
};

export type DashboardGroupedValueDto = DashboardNamedValueDto & {
  id: string;
  code: string | null;
};

export type DashboardRepositoryValueByCurrencyDto = {
  currency: string | null;
  total: number;
  avg: number;
  count: number;
};

export type DashboardVendorValueByCurrencyDto = {
  id: string;
  code: string | null;
  label: string;
  currency: string | null;
  value: number;
};

export type DashboardRepositoryOverviewDto = Omit<
  DashboardRepositoryDto,
  'byDepartment' | 'byVendorCount' | 'byVendorValue'
> & {
  byDepartment: DashboardGroupedCountDto[];
  byVendorCount: DashboardGroupedCountDto[];
  byVendorValue: DashboardGroupedValueDto[];
  suspended: number;
  amended: number;
  renewal: number;
  valueByCurrency: DashboardRepositoryValueByCurrencyDto[];
  byVendorValueByCurrency: DashboardVendorValueByCurrencyDto[];
};

export type DashboardLifecycleDto = {
  approvalOutcomes: DashboardNamedCountDto[];
};

export type DashboardOverallDto = {
  mix: DashboardNamedCountDto[];
  byFeature: DashboardNamedCountDto[];
  portfolioHealth: DashboardNamedCountDto[];
  activityByFeature: DashboardNamedCountDto[];
};

export type DashboardModuleApprovalsDto = {
  pending: number;
  slaOverdue: number;
};

export type DashboardApprovalsDto = {
  contracts: DashboardModuleApprovalsDto;
  rfp: DashboardModuleApprovalsDto;
};

export type DashboardOverviewDto = {
  rangeDays: DashboardRangeDays;
  kpis: DashboardKpisDto;
  statusDistribution: DashboardStatusBucketDto[];
  bottlenecks: DashboardBottleneckDto[];
  recentActivity: DashboardActivityItemDto[];
  upcomingRenewals: DashboardRenewalRowDto[];
  recentContracts: DashboardContractRowDto[];
  repository: DashboardRepositoryOverviewDto;
  lifecycle: DashboardLifecycleDto;
  overall: DashboardOverallDto;
};

/** Permission-gated widget counts for the home dashboard. */
export type DashboardSummaryDto = {
  contracts_lifecycle: DashboardNamedCountDto[];
  repository: DashboardNamedCountDto[];
  rfp_management: DashboardNamedCountDto[];
  proposal_management: DashboardNamedCountDto[];
};
