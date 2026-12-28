import { Injectable } from '@nestjs/common';
import { InfrastructureRegistryService } from '../infrastructure/infrastructure-registry.service.js';
import { CloudWatchService, type TenantMetricsResult, type TenantAlarmStatus } from './cloudwatch.service.js';

export interface TenantMonitoringSummary {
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

@Injectable()
export class MonitoringService {
  constructor(
    private readonly infraRegistry: InfrastructureRegistryService,
    private readonly cloudwatch: CloudWatchService,
  ) {}

  async getSummary(
    tenantSlug: string,
    stage = 'dev',
  ): Promise<TenantMonitoringSummary> {
    const infra = await this.infraRegistry.getTenantInfrastructure(
      tenantSlug,
      stage,
    );

    const endTime = new Date();
    const startTime = new Date(endTime.getTime() - 15 * 60 * 1000); // last 15 mins

    const [metrics, alarms] = await Promise.all([
      this.cloudwatch.getTenantMetrics(infra, startTime, endTime, 300),
      this.cloudwatch.getTenantAlarms(infra),
    ]);

    const activeAlarms = alarms.filter((a) => a.stateValue === 'ALARM');
    let status: 'healthy' | 'degraded' | 'critical' = 'healthy';
    if (activeAlarms.length > 0) {
      status = activeAlarms.some((a) =>
        a.alarmName.includes('dlq') || a.alarmName.includes('5xx')
      )
        ? 'critical'
        : 'degraded';
    }

    const latestVal = (arr: { value: number }[]) =>
      arr.length > 0 ? arr[arr.length - 1].value : 0;
    const sumVal = (arr: { value: number }[]) =>
      arr.reduce((sum, item) => sum + item.value, 0);

    const totalRequests = sumVal(metrics.api.requests);
    const total4xx = sumVal(metrics.api.errors4xx);
    const total5xx = sumVal(metrics.api.errors5xx);
    const errorRate =
      totalRequests > 0
        ? Number((((total4xx + total5xx) / totalRequests) * 100).toFixed(2))
        : 0;

    return {
      tenantSlug,
      stage,
      status,
      activeAlarmsCount: activeAlarms.length,
      timestamp: endTime.toISOString(),
      aurora: {
        cpu: latestVal(metrics.aurora.cpu),
        acu: latestVal(metrics.aurora.acu),
        connections: latestVal(metrics.aurora.connections),
      },
      api: {
        requests: totalRequests,
        errorRate,
        latencyMs: latestVal(metrics.api.latencyMs),
      },
      queue: {
        pending: latestVal(metrics.sqs.pendingMessages),
        oldestMessageSeconds: latestVal(metrics.sqs.oldestMessageAgeSeconds),
        dlqMessages: latestVal(metrics.sqs.dlqMessages),
      },
      storage: {
        bytes: metrics.storage.bucketSizeBytes,
        objects: metrics.storage.numberOfObjects,
      },
      cloudfront: {
        requests: sumVal(metrics.cloudfront.requests),
        errorRate: latestVal(metrics.cloudfront.errors5xxRate),
      },
      lambda: {
        functionCount: 5, // Dedicated tenant Lambdas: API, AI Worker, Notification, Migration, Scheduled
        invocations: sumVal(metrics.lambda.invocations),
        errors: sumVal(metrics.lambda.errors),
        avgDurationMs: latestVal(metrics.lambda.durationMs),
        throttles: sumVal(metrics.lambda.throttles),
        concurrentExecutions: latestVal(metrics.lambda.concurrentExecutions),
      },
    };
  }

  async getMetrics(
    tenantSlug: string,
    range = '24h',
    period = 300,
    stage = 'dev',
  ): Promise<TenantMetricsResult> {
    const infra = await this.infraRegistry.getTenantInfrastructure(
      tenantSlug,
      stage,
    );

    const endTime = new Date();
    let startTime = new Date(endTime.getTime() - 24 * 60 * 60 * 1000);

    if (range === '1h') {
      startTime = new Date(endTime.getTime() - 60 * 60 * 1000);
      period = 60;
    } else if (range === '7d') {
      startTime = new Date(endTime.getTime() - 7 * 24 * 60 * 60 * 1000);
      period = 3600;
    } else if (range === '30d') {
      startTime = new Date(endTime.getTime() - 30 * 24 * 60 * 60 * 1000);
      period = 86400;
    }

    return this.cloudwatch.getTenantMetrics(infra, startTime, endTime, period);
  }

  async getAlarms(
    tenantSlug: string,
    stage = 'dev',
  ): Promise<TenantAlarmStatus[]> {
    const infra = await this.infraRegistry.getTenantInfrastructure(
      tenantSlug,
      stage,
    );
    return this.cloudwatch.getTenantAlarms(infra);
  }

  async getLogs(
    tenantSlug: string,
    options?: {
      stage?: string;
      component?: string;
      limit?: number;
      filterPattern?: string;
    },
  ) {
    const infra = await this.infraRegistry.getTenantInfrastructure(
      tenantSlug,
      options?.stage ?? 'dev',
    );
    return this.cloudwatch.getTenantLogs(infra, {
      component: options?.component,
      limit: options?.limit ?? 50,
      filterPattern: options?.filterPattern,
    });
  }
}
