import { adminFetch } from '../../../lib/api.js';

const API_BASE =
  import.meta.env.VITE_ADMIN_API_URL ?? 'http://localhost:3001/api';

export interface MonitoringSummary {
  tenantSlug: string;
  stage: string;
  status: 'healthy' | 'degraded' | 'critical';
  activeAlarmsCount: number;
  timestamp: string;
  aurora: {
    cpu: number;
    acu: number;
    connections: number;
  };
  api: {
    requests: number;
    errorRate: number;
    latencyMs: number;
  };
  queue: {
    pending: number;
    oldestMessageSeconds: number;
    dlqMessages: number;
  };
  storage: {
    bytes: number;
    objects: number;
  };
  cloudfront: {
    requests: number;
    errorRate: number;
  };
  lambda: {
    functionCount: number;
    invocations: number;
    errors: number;
    avgDurationMs: number;
    throttles: number;
    concurrentExecutions: number;
  };
}

export interface MetricDataPoint {
  timestamp: string;
  value: number;
}

export interface TenantMetricsResult {
  period: number;
  aurora: {
    cpu: MetricDataPoint[];
    acu: MetricDataPoint[];
    connections: MetricDataPoint[];
  };
  api: {
    requests: MetricDataPoint[];
    errors4xx: MetricDataPoint[];
    errors5xx: MetricDataPoint[];
    latencyMs: MetricDataPoint[];
  };
  sqs: {
    pendingMessages: MetricDataPoint[];
    oldestMessageAgeSeconds: MetricDataPoint[];
    dlqMessages: MetricDataPoint[];
  };
  storage: {
    bucketSizeBytes: number;
    numberOfObjects: number;
  };
  cloudfront: {
    requests: MetricDataPoint[];
    errors5xxRate: MetricDataPoint[];
  };
  lambda: {
    invocations: MetricDataPoint[];
    errors: MetricDataPoint[];
    durationMs: MetricDataPoint[];
    throttles: MetricDataPoint[];
    concurrentExecutions: MetricDataPoint[];
  };
}

export interface TenantAlarmStatus {
  alarmName: string;
  stateValue: 'OK' | 'ALARM' | 'INSUFFICIENT_DATA';
  stateReason?: string;
  updatedTimestamp?: string;
}

export interface CostSummary {
  tenantSlug: string;
  currentMonth: {
    period: string;
    cost: number;
    currency: string;
  };
  previousMonth: {
    period: string;
    cost: number;
  };
  changePercentage: number;
  lastUpdatedAt: string;
}

export interface CostTrend {
  tenantSlug: string;
  monthly: { period: string; cost: number }[];
  dailyCurrentMonth: { period: string; cost: number }[];
}

export interface ServiceCost {
  service: string;
  cost: number;
  percentage: number;
}

export async function fetchMonitoringSummary(
  slug: string,
  stage = 'dev',
): Promise<MonitoringSummary> {
  return adminFetch<MonitoringSummary>(
    `/admin/tenants/${slug}/monitoring/summary?stage=${stage}`,
  );
}

export async function fetchMonitoringMetrics(
  slug: string,
  range = '24h',
  stage = 'dev',
): Promise<TenantMetricsResult> {
  return adminFetch<TenantMetricsResult>(
    `/admin/tenants/${slug}/monitoring/metrics?range=${range}&stage=${stage}`,
  );
}

export async function fetchMonitoringAlarms(
  slug: string,
  stage = 'dev',
): Promise<TenantAlarmStatus[]> {
  return adminFetch<TenantAlarmStatus[]>(
    `/admin/tenants/${slug}/monitoring/alarms?stage=${stage}`,
  );
}

export async function fetchCostSummary(slug: string): Promise<CostSummary> {
  return adminFetch<CostSummary>(`/admin/tenants/${slug}/costs/summary`);
}

export async function fetchCostTrend(
  slug: string,
  months = 6,
): Promise<CostTrend> {
  return adminFetch<CostTrend>(
    `/admin/tenants/${slug}/costs/trend?months=${months}`,
  );
}

export async function fetchCostByService(
  slug: string,
  month?: string,
): Promise<ServiceCost[]> {
  const url = month
    ? `/admin/tenants/${slug}/costs/services?month=${month}`
    : `/admin/tenants/${slug}/costs/services`;
  return adminFetch<ServiceCost[]>(url);
}

export interface TenantLogEvent {
  eventId: string;
  timestamp: string;
  message: string;
  logStreamName?: string;
  component: string;
}

export async function fetchMonitoringLogs(
  slug: string,
  options?: {
    stage?: string;
    component?: string;
    limit?: number;
    filter?: string;
  },
): Promise<TenantLogEvent[]> {
  const params = new URLSearchParams();
  params.set('stage', options?.stage ?? 'dev');
  if (options?.component) params.set('component', options.component);
  if (options?.limit) params.set('limit', String(options.limit));
  if (options?.filter) params.set('filter', options.filter);

  return adminFetch<TenantLogEvent[]>(
    `/admin/tenants/${slug}/monitoring/logs?${params.toString()}`,
  );
}

