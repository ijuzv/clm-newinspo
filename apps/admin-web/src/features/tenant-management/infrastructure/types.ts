export type InfrastructureDashboardStatus =
  | 'mock'
  | 'loading'
  | 'ready'
  | 'error'
  | 'no-access';

export interface InfrastructureDashboardConfig {
  tenantId: string;
  dashboardType: 'infrastructure';
  provider: 'aws';
  embedUrl?: string | null;
  status: InfrastructureDashboardStatus;
}

export type InfraEnvironment = 'all' | 'production' | 'staging' | 'development';
export type InfraRegion = 'all' | 'ap-south-1' | 'ap-southeast-1' | 'us-east-1';
export type InfraTimeRange = '24h' | '7d' | '30d';

export interface InfraFilters {
  environment: InfraEnvironment;
  region: InfraRegion;
  timeRange: InfraTimeRange;
}

export type InfraHealthTone = 'healthy' | 'warning' | 'critical';

export interface InfraSummaryCard {
  id: string;
  labelKey: string;
  value: string;
  meta: string;
  tone: InfraHealthTone;
}

export interface InfraTimeSeries {
  label: string;
  unit: string;
  points: number[];
  current: number;
  tone?: InfraHealthTone;
}

export interface InfrastructureData {
  tenantId: string;
  tenantName: string;
  environmentLabel: string;
  regionLabel: string;
  summary: InfraSummaryCard[];
  charts: {
    cpu: InfraTimeSeries;
    memory: InfraTimeSeries;
    network: InfraTimeSeries;
    ec2Health: InfraTimeSeries;
    rdsHealth: InfraTimeSeries;
    lambdaInvocations: InfraTimeSeries;
    errorRate: InfraTimeSeries;
    apiRequests: InfraTimeSeries;
    monthlyCost: InfraTimeSeries;
    resourceDistribution: { label: string; pct: number }[];
  };
  compute: {
    running: number;
    stopped: number;
    cpuUtilization: number;
  };
  database: {
    available: number;
    storageGb: number;
    connections: number;
    cpuUtilization: number;
  };
  serverless: {
    invocations: number;
    errors: number;
    avgDurationMs: number;
  };
  storage: {
    buckets: number;
    consumedTb: number;
    growthPct: number;
  };
  monitoring: {
    active: number;
    critical: number;
    warning: number;
    resolved: number;
  };
  alerts: { id: string; severity: InfraHealthTone; message: string; at: string }[];
}
