import type {
  InfraFilters,
  InfrastructureData,
  InfraTimeSeries,
} from './types.js';

function series(
  label: string,
  unit: string,
  points: number[],
  tone?: InfraTimeSeries['tone'],
): InfraTimeSeries {
  return { label, unit, points, current: points.at(-1) ?? 0, tone };
}

const ACME_BASE: Omit<InfrastructureData, 'tenantId' | 'tenantName'> = {
  environmentLabel: 'Production',
  regionLabel: 'ap-south-1',
  summary: [
    {
      id: 'accounts',
      labelKey: 'infrastructure.summary.accounts',
      value: '2',
      meta: 'Healthy',
      tone: 'healthy',
    },
    {
      id: 'ec2',
      labelKey: 'infrastructure.summary.ec2',
      value: '24',
      meta: '22 Running · 2 Stopped',
      tone: 'healthy',
    },
    {
      id: 'rds',
      labelKey: 'infrastructure.summary.rds',
      value: '6',
      meta: 'All Healthy',
      tone: 'healthy',
    },
    {
      id: 'lambda',
      labelKey: 'infrastructure.summary.lambda',
      value: '48',
      meta: '46 Healthy · 2 Warning',
      tone: 'warning',
    },
    {
      id: 's3',
      labelKey: 'infrastructure.summary.s3',
      value: '18',
      meta: 'Healthy',
      tone: 'healthy',
    },
    {
      id: 'alarms',
      labelKey: 'infrastructure.summary.alarms',
      value: '3',
      meta: 'Requires Attention',
      tone: 'critical',
    },
  ],
  charts: {
    cpu: series('CPU Utilization', '%', [42, 48, 51, 47, 55, 52, 49, 58, 54, 50, 53, 47]),
    memory: series('Memory Utilization', '%', [61, 63, 62, 65, 64, 66, 68, 67, 65, 64, 63, 62]),
    network: series('Network Traffic', 'Mbps', [820, 910, 880, 940, 1020, 980, 1050, 990, 1010, 960, 1005, 970]),
    ec2Health: series('EC2 Instance Health', '%', [96, 96, 95, 96, 94, 96, 96, 95, 96, 96, 96, 96]),
    rdsHealth: series('RDS Health', '%', [100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100]),
    lambdaInvocations: series(
      'Lambda Invocations',
      'K',
      [120, 135, 128, 142, 138, 155, 148, 162, 158, 151, 159, 147],
    ),
    errorRate: series('Error Rate', '%', [0.4, 0.5, 0.3, 0.6, 0.4, 0.5, 0.7, 0.4, 0.3, 0.5, 0.4, 0.4], 'warning'),
    apiRequests: series('API Requests', 'K/min', [18, 21, 19, 23, 22, 25, 24, 26, 23, 22, 24, 21]),
    monthlyCost: series('Monthly AWS Cost', 'USD', [42, 44, 43, 45, 46, 47, 48, 49, 48, 50, 51, 52]),
    resourceDistribution: [
      { label: 'EC2', pct: 38 },
      { label: 'RDS', pct: 22 },
      { label: 'Lambda', pct: 14 },
      { label: 'S3', pct: 12 },
      { label: 'Other', pct: 14 },
    ],
  },
  compute: { running: 22, stopped: 2, cpuUtilization: 53 },
  database: { available: 6, storageGb: 1240, connections: 186, cpuUtilization: 34 },
  serverless: { invocations: 159_000, errors: 42, avgDurationMs: 248 },
  storage: { buckets: 18, consumedTb: 4.2, growthPct: 6.4 },
  monitoring: { active: 3, critical: 1, warning: 2, resolved: 14 },
  alerts: [
    {
      id: 'al-1',
      severity: 'critical',
      message: 'RDS CPU > 85% on acme-prod-db-primary',
      at: '2026-09-01T08:12:00.000Z',
    },
    {
      id: 'al-2',
      severity: 'warning',
      message: 'Lambda error rate elevated on acme-sync-worker',
      at: '2026-09-01T07:45:00.000Z',
    },
    {
      id: 'al-3',
      severity: 'warning',
      message: 'S3 bucket policy drift detected',
      at: '2026-09-01T06:30:00.000Z',
    },
  ],
};

function scaleValue(value: number, factor: number, min = 1) {
  return Math.max(min, Math.round(value * factor));
}

function applyFilters(
  data: InfrastructureData,
  filters: InfraFilters,
): InfrastructureData {
  const envFactor =
    filters.environment === 'staging'
      ? 0.55
      : filters.environment === 'development'
        ? 0.35
        : filters.environment === 'production'
          ? 1
          : 0.85;
  const regionFactor =
    filters.region === 'all'
      ? 1
      : filters.region === 'ap-south-1'
        ? 1
        : 0.72;
  const factor = envFactor * regionFactor;

  const scaleSeries = (s: InfraTimeSeries) => ({
    ...s,
    points: s.points.map((p) => Math.round(p * factor * 10) / 10),
    current: Math.round(s.current * factor * 10) / 10,
  });

  return {
    ...data,
    environmentLabel:
      filters.environment === 'all'
        ? data.environmentLabel
        : filters.environment.charAt(0).toUpperCase() + filters.environment.slice(1),
    regionLabel: filters.region === 'all' ? 'All Regions' : filters.region,
    summary: data.summary.map((card) => {
      if (card.id === 'accounts') return card;
      const num = Number.parseInt(card.value, 10);
      if (Number.isNaN(num)) return card;
      return { ...card, value: String(scaleValue(num, factor)) };
    }),
    charts: {
      ...data.charts,
      cpu: scaleSeries(data.charts.cpu),
      memory: scaleSeries(data.charts.memory),
      network: scaleSeries(data.charts.network),
      lambdaInvocations: scaleSeries(data.charts.lambdaInvocations),
      apiRequests: scaleSeries(data.charts.apiRequests),
      monthlyCost: scaleSeries(data.charts.monthlyCost),
    },
    compute: {
      ...data.compute,
      running: scaleValue(data.compute.running, factor),
      stopped: scaleValue(data.compute.stopped, factor, 0),
      cpuUtilization: Math.round(data.compute.cpuUtilization * factor),
    },
    database: {
      ...data.database,
      available: scaleValue(data.database.available, factor),
      connections: scaleValue(data.database.connections, factor),
    },
    serverless: {
      ...data.serverless,
      invocations: scaleValue(data.serverless.invocations, factor, 1000),
      errors: scaleValue(data.serverless.errors, factor, 1),
    },
    storage: {
      ...data.storage,
      buckets: scaleValue(data.storage.buckets, factor),
      consumedTb: Math.round(data.storage.consumedTb * factor * 10) / 10,
    },
  };
}

export function getInfrastructureMock(
  tenantId: string,
  tenantName: string,
  filters: InfraFilters,
): InfrastructureData {
  const tenantFactor =
    tenantId === 'acme'
      ? 1
      : tenantId === 'northwind'
        ? 0.45
        : tenantId === 'globex'
          ? 0.6
          : 0.3;

  const base: InfrastructureData = {
    tenantId,
    tenantName,
    ...ACME_BASE,
    summary: ACME_BASE.summary.map((c) => {
      if (c.id === 'accounts') return c;
      const num = Number.parseInt(c.value, 10);
      if (Number.isNaN(num)) return c;
      return { ...c, value: String(scaleValue(num, tenantFactor)) };
    }),
    compute: {
      running: scaleValue(ACME_BASE.compute.running, tenantFactor),
      stopped: scaleValue(ACME_BASE.compute.stopped, tenantFactor, 0),
      cpuUtilization: Math.round(ACME_BASE.compute.cpuUtilization * tenantFactor),
    },
    database: {
      available: scaleValue(ACME_BASE.database.available, tenantFactor),
      storageGb: scaleValue(ACME_BASE.database.storageGb, tenantFactor, 100),
      connections: scaleValue(ACME_BASE.database.connections, tenantFactor),
      cpuUtilization: Math.round(ACME_BASE.database.cpuUtilization * tenantFactor),
    },
    serverless: {
      invocations: scaleValue(ACME_BASE.serverless.invocations, tenantFactor, 1000),
      errors: scaleValue(ACME_BASE.serverless.errors, tenantFactor, 1),
      avgDurationMs: ACME_BASE.serverless.avgDurationMs,
    },
    storage: {
      buckets: scaleValue(ACME_BASE.storage.buckets, tenantFactor),
      consumedTb: Math.round(ACME_BASE.storage.consumedTb * tenantFactor * 10) / 10,
      growthPct: ACME_BASE.storage.growthPct,
    },
    monitoring: {
      ...ACME_BASE.monitoring,
      active: tenantFactor < 0.5 ? 1 : ACME_BASE.monitoring.active,
      critical: tenantFactor < 0.5 ? 0 : ACME_BASE.monitoring.critical,
    },
    alerts:
      tenantFactor < 0.5
        ? ACME_BASE.alerts.slice(0, 1)
        : ACME_BASE.alerts,
  };

  return applyFilters(base, filters);
}

export function createDashboardConfig(
  tenantId: string,
): import('./types.js').InfrastructureDashboardConfig {
  return {
    tenantId,
    dashboardType: 'infrastructure',
    provider: 'aws',
    embedUrl: null,
    status: 'mock',
  };
}
