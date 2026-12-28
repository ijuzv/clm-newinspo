export type DashboardRangeDays = 7 | 30 | 90 | 365;

export type DashboardNamedCount = { label: string; count: number };
export type DashboardNamedValue = { label: string; value: number };
export type DashboardMonthPoint = { month: string; count: number; value: number };

export type DashboardRepository = {
  total: number;
  active: number;
  expired: number;
  upcoming: number;
  endingSoon: number;
  totalValue: number;
  avgValue: number;
  vendorCount: number;
  departmentCount: number;
  status: DashboardNamedCount[];
  byDepartment: DashboardNamedCount[];
  byVendorCount: DashboardNamedCount[];
  byVendorValue: DashboardNamedValue[];
  monthly: DashboardMonthPoint[];
  endingSoonRows: {
    id: string;
    title: string;
    vendorName: string;
    endDate: string;
  }[];
};

export type DashboardOverview = {
  rangeDays: DashboardRangeDays;
  kpis: {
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
    users: number;
    departments: number;
    publishedForms: number;
    publishedWorkflows: number;
    notificationTemplates: number;
    connectors: number;
    budgetInRange: number;
  };
  statusDistribution: { status: string; count: number }[];
  bottlenecks: {
    levelOrder: number;
    levelLabel: string;
    avgDays: number;
    count: number;
  }[];
  recentActivity: {
    id: string;
    type: string;
    title: string;
    at: string;
  }[];
  upcomingRenewals: {
    id: string;
    title: string;
    vendorName: string;
    endDate: string;
  }[];
  recentContracts: {
    id: string;
    title: string;
    vendorName: string;
    status: string;
    createdAt: string;
  }[];
  repository: DashboardRepository;
  lifecycle: {
    approvalOutcomes: DashboardNamedCount[];
  };
  overall: {
    mix: DashboardNamedCount[];
    byFeature: DashboardNamedCount[];
    portfolioHealth: DashboardNamedCount[];
    activityByFeature: DashboardNamedCount[];
  };
};

/** Permission-gated widget counts for non-admin dashboard. */
export type DashboardSummary = {
  contracts_lifecycle: DashboardNamedCount[];
  repository: DashboardNamedCount[];
  rfp_management: DashboardNamedCount[];
  proposal_management: DashboardNamedCount[];
};
