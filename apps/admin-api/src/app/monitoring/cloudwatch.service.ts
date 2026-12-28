import { Injectable, Logger } from '@nestjs/common';
import {
  CloudWatchClient,
  GetMetricDataCommand,
  DescribeAlarmsCommand,
  type MetricDataQuery,
} from '@aws-sdk/client-cloudwatch';
import {
  CloudWatchLogsClient,
  FilterLogEventsCommand,
} from '@aws-sdk/client-cloudwatch-logs';
import type { TenantInfrastructureConfig } from '../infrastructure/infrastructure-registry.service.js';

export interface TenantLogEvent {
  eventId: string;
  timestamp: string;
  message: string;
  logStreamName?: string;
  component: string;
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

@Injectable()
export class CloudWatchService {
  private readonly logger = new Logger(CloudWatchService.name);
  private readonly regionalClients = new Map<string, CloudWatchClient>();
  private readonly globalClient = new CloudWatchClient({ region: 'us-east-1' });

  private getClient(region: string): CloudWatchClient {
    let client = this.regionalClients.get(region);
    if (!client) {
      client = new CloudWatchClient({ region });
      this.regionalClients.set(region, client);
    }
    return client;
  }

  async getTenantMetrics(
    infra: TenantInfrastructureConfig,
    startTime: Date,
    endTime: Date,
    period = 300,
  ): Promise<TenantMetricsResult> {
    const client = this.getClient(infra.awsRegion);
    const queries: MetricDataQuery[] = [];

    // 1. Aurora Metrics
    if (infra.dbClusterIdentifier) {
      queries.push(
        {
          Id: 'aurora_cpu',
          MetricStat: {
            Metric: {
              Namespace: 'AWS/RDS',
              MetricName: 'CPUUtilization',
              Dimensions: [
                { Name: 'DBClusterIdentifier', Value: infra.dbClusterIdentifier },
              ],
            },
            Period: period,
            Stat: 'Average',
          },
        },
        {
          Id: 'aurora_acu',
          MetricStat: {
            Metric: {
              Namespace: 'AWS/RDS',
              MetricName: 'ServerlessDatabaseCapacity',
              Dimensions: [
                { Name: 'DBClusterIdentifier', Value: infra.dbClusterIdentifier },
              ],
            },
            Period: period,
            Stat: 'Average',
          },
        },
        {
          Id: 'aurora_connections',
          MetricStat: {
            Metric: {
              Namespace: 'AWS/RDS',
              MetricName: 'DatabaseConnections',
              Dimensions: [
                { Name: 'DBClusterIdentifier', Value: infra.dbClusterIdentifier },
              ],
            },
            Period: period,
            Stat: 'Average',
          },
        },
      );
    }

    // 2. API Gateway Metrics (HTTP API v2)
    if (infra.apiGatewayId) {
      const apiDimensions = [{ Name: 'ApiId', Value: infra.apiGatewayId }];
      queries.push(
        {
          Id: 'api_count',
          MetricStat: {
            Metric: {
              Namespace: 'AWS/ApiGateway',
              MetricName: 'Count',
              Dimensions: apiDimensions,
            },
            Period: period,
            Stat: 'Sum',
          },
        },
        {
          Id: 'api_4xx',
          MetricStat: {
            Metric: {
              Namespace: 'AWS/ApiGateway',
              MetricName: '4XX',
              Dimensions: apiDimensions,
            },
            Period: period,
            Stat: 'Sum',
          },
        },
        {
          Id: 'api_5xx',
          MetricStat: {
            Metric: {
              Namespace: 'AWS/ApiGateway',
              MetricName: '5XX',
              Dimensions: apiDimensions,
            },
            Period: period,
            Stat: 'Sum',
          },
        },
        {
          Id: 'api_latency',
          MetricStat: {
            Metric: {
              Namespace: 'AWS/ApiGateway',
              MetricName: 'Latency',
              Dimensions: apiDimensions,
            },
            Period: period,
            Stat: 'Average',
          },
        },
      );
    }

    // 3. SQS Metrics
    const queueName = infra.sqsQueueName?.includes('/')
      ? infra.sqsQueueName.split('/').pop()
      : infra.sqsQueueName;
    const dlqName = infra.sqsDlqName?.includes('/')
      ? infra.sqsDlqName.split('/').pop()
      : infra.sqsDlqName;

    if (queueName) {
      queries.push(
        {
          Id: 'sqs_visible',
          MetricStat: {
            Metric: {
              Namespace: 'AWS/SQS',
              MetricName: 'ApproximateNumberOfMessagesVisible',
              Dimensions: [
                { Name: 'QueueName', Value: queueName },
              ],
            },
            Period: period,
            Stat: 'Maximum',
          },
        },
        {
          Id: 'sqs_oldest_age',
          MetricStat: {
            Metric: {
              Namespace: 'AWS/SQS',
              MetricName: 'ApproximateAgeOfOldestMessage',
              Dimensions: [
                { Name: 'QueueName', Value: queueName },
              ],
            },
            Period: period,
            Stat: 'Maximum',
          },
        },
      );
    }

    if (dlqName) {
      queries.push({
        Id: 'sqs_dlq',
        MetricStat: {
          Metric: {
            Namespace: 'AWS/SQS',
            MetricName: 'ApproximateNumberOfMessagesVisible',
            Dimensions: [
              { Name: 'QueueName', Value: dlqName },
            ],
          },
          Period: period,
          Stat: 'Maximum',
        },
      });
    }

    // 4. Lambda Metrics (5 Core V1 Metrics: Invocations, Errors, Duration, Throttles, ConcurrentExecutions)
    if (infra.apiFunctionName) {
      queries.push(
        {
          Id: 'lambda_invocations',
          MetricStat: {
            Metric: {
              Namespace: 'AWS/Lambda',
              MetricName: 'Invocations',
              Dimensions: [{ Name: 'FunctionName', Value: infra.apiFunctionName }],
            },
            Period: period,
            Stat: 'Sum',
          },
        },
        {
          Id: 'lambda_errors',
          MetricStat: {
            Metric: {
              Namespace: 'AWS/Lambda',
              MetricName: 'Errors',
              Dimensions: [{ Name: 'FunctionName', Value: infra.apiFunctionName }],
            },
            Period: period,
            Stat: 'Sum',
          },
        },
        {
          Id: 'lambda_duration',
          MetricStat: {
            Metric: {
              Namespace: 'AWS/Lambda',
              MetricName: 'Duration',
              Dimensions: [{ Name: 'FunctionName', Value: infra.apiFunctionName }],
            },
            Period: period,
            Stat: 'Average',
          },
        },
        {
          Id: 'lambda_throttles',
          MetricStat: {
            Metric: {
              Namespace: 'AWS/Lambda',
              MetricName: 'Throttles',
              Dimensions: [{ Name: 'FunctionName', Value: infra.apiFunctionName }],
            },
            Period: period,
            Stat: 'Sum',
          },
        },
        {
          Id: 'lambda_concurrency',
          MetricStat: {
            Metric: {
              Namespace: 'AWS/Lambda',
              MetricName: 'ConcurrentExecutions',
              Dimensions: [{ Name: 'FunctionName', Value: infra.apiFunctionName }],
            },
            Period: period,
            Stat: 'Maximum',
          },
        },
      );
    }

    const resultMap: Record<string, MetricDataPoint[]> = {};

    // 4. S3 Storage Metrics (Daily metric from AWS/S3 - requires >= 48h lookback)
    let latestS3Bytes = 0;
    let latestS3Objects = 0;

    if (infra.s3BucketName) {
      try {
        const s3StartTime = new Date(endTime.getTime() - 72 * 60 * 60 * 1000); // 72h lookback for daily metrics
        const s3Command = new GetMetricDataCommand({
          StartTime: s3StartTime,
          EndTime: endTime,
          MetricDataQueries: [
            {
              Id: 's3_bytes',
              MetricStat: {
                Metric: {
                  Namespace: 'AWS/S3',
                  MetricName: 'BucketSizeBytes',
                  Dimensions: [
                    { Name: 'BucketName', Value: infra.s3BucketName },
                    { Name: 'StorageType', Value: 'StandardStorage' },
                  ],
                },
                Period: 86400,
                Stat: 'Average',
              },
            },
            {
              Id: 's3_objects',
              MetricStat: {
                Metric: {
                  Namespace: 'AWS/S3',
                  MetricName: 'NumberOfObjects',
                  Dimensions: [
                    { Name: 'BucketName', Value: infra.s3BucketName },
                    { Name: 'StorageType', Value: 'AllStorageTypes' },
                  ],
                },
                Period: 86400,
                Stat: 'Average',
              },
            },
          ],
        });
        const s3Res = await client.send(s3Command);
        for (const res of s3Res.MetricDataResults ?? []) {
          if (res.Id === 's3_bytes' && res.Values && res.Values.length > 0) {
            latestS3Bytes = Math.round(res.Values[res.Values.length - 1]);
          }
          if (res.Id === 's3_objects' && res.Values && res.Values.length > 0) {
            latestS3Objects = Math.round(res.Values[res.Values.length - 1]);
          }
        }
      } catch (err) {
        this.logger.error(`Error querying S3 metrics for ${infra.tenantSlug}:`, err);
      }
    }

    if (queries.length > 0) {
      try {
        const command = new GetMetricDataCommand({
          StartTime: startTime,
          EndTime: endTime,
          MetricDataQueries: queries,
        });
        const response = await client.send(command);

        if (response.MetricDataResults) {
          for (const res of response.MetricDataResults) {
            if (!res.Id) continue;
            const points: MetricDataPoint[] = [];
            if (res.Timestamps && res.Values) {
              for (let i = 0; i < res.Timestamps.length; i++) {
                points.push({
                  timestamp: res.Timestamps[i].toISOString(),
                  value: Number(res.Values[i].toFixed(2)),
                });
              }
            }
            // Sort ascending by timestamp
            resultMap[res.Id] = points.sort(
              (a, b) =>
                new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime(),
            );
          }
        }
      } catch (err) {
        this.logger.error(`Error querying CloudWatch metrics for ${infra.tenantSlug}:`, err);
      }
    }

    // 5. CloudFront in us-east-1
    let cfRequests: MetricDataPoint[] = [];
    let cfErrors: MetricDataPoint[] = [];

    if (infra.cloudfrontDistributionId) {
      try {
        const cfCommand = new GetMetricDataCommand({
          StartTime: startTime,
          EndTime: endTime,
          MetricDataQueries: [
            {
              Id: 'cf_requests',
              MetricStat: {
                Metric: {
                  Namespace: 'AWS/CloudFront',
                  MetricName: 'Requests',
                  Dimensions: [
                    { Name: 'DistributionId', Value: infra.cloudfrontDistributionId },
                    { Name: 'Region', Value: 'Global' },
                  ],
                },
                Period: period,
                Stat: 'Sum',
              },
            },
            {
              Id: 'cf_5xx',
              MetricStat: {
                Metric: {
                  Namespace: 'AWS/CloudFront',
                  MetricName: '5xxErrorRate',
                  Dimensions: [
                    { Name: 'DistributionId', Value: infra.cloudfrontDistributionId },
                    { Name: 'Region', Value: 'Global' },
                  ],
                },
                Period: period,
                Stat: 'Average',
              },
            },
          ],
        });
        const cfRes = await this.globalClient.send(cfCommand);
        for (const res of cfRes.MetricDataResults ?? []) {
          const points = (res.Timestamps || []).map((t, idx) => ({
            timestamp: t.toISOString(),
            value: Number((res.Values?.[idx] ?? 0).toFixed(2)),
          }));
          if (res.Id === 'cf_requests') cfRequests = points;
          if (res.Id === 'cf_5xx') cfErrors = points;
        }
      } catch (err) {
        this.logger.error(`Error querying CloudFront metrics:`, err);
      }
    }

    return {
      period,
      aurora: {
        cpu: resultMap['aurora_cpu'] ?? [],
        acu: resultMap['aurora_acu'] ?? [],
        connections: resultMap['aurora_connections'] ?? [],
      },
      api: {
        requests: resultMap['api_count'] ?? [],
        errors4xx: resultMap['api_4xx'] ?? [],
        errors5xx: resultMap['api_5xx'] ?? [],
        latencyMs: resultMap['api_latency'] ?? [],
      },
      sqs: {
        pendingMessages: resultMap['sqs_visible'] ?? [],
        oldestMessageAgeSeconds: resultMap['sqs_oldest_age'] ?? [],
        dlqMessages: resultMap['sqs_dlq'] ?? [],
      },
      storage: {
        bucketSizeBytes: latestS3Bytes,
        numberOfObjects: latestS3Objects,
      },
      cloudfront: {
        requests: cfRequests,
        errors5xxRate: cfErrors,
      },
      lambda: {
        invocations: resultMap['lambda_invocations'] ?? [],
        errors: resultMap['lambda_errors'] ?? [],
        durationMs: resultMap['lambda_duration'] ?? [],
        throttles: resultMap['lambda_throttles'] ?? [],
        concurrentExecutions: resultMap['lambda_concurrency'] ?? [],
      },
    };
  }

  async getTenantAlarms(
    infra: TenantInfrastructureConfig,
  ): Promise<TenantAlarmStatus[]> {
    const client = this.getClient(infra.awsRegion);
    const alarmPrefix = `clm-${infra.stage}-${infra.tenantSlug}`;

    try {
      const command = new DescribeAlarmsCommand({
        AlarmNamePrefix: alarmPrefix,
        MaxRecords: 50,
      });
      const response = await client.send(command);

      return (response.MetricAlarms ?? []).map((alarm) => ({
        alarmName: alarm.AlarmName ?? '',
        stateValue: (alarm.StateValue as 'OK' | 'ALARM' | 'INSUFFICIENT_DATA') ?? 'OK',
        stateReason: alarm.StateReason,
        updatedTimestamp: alarm.StateUpdatedTimestamp?.toISOString(),
      }));
    } catch (err) {
      this.logger.error(`Error querying CloudWatch alarms for ${infra.tenantSlug}:`, err);
      return [];
    }
  }

  private readonly regionalLogsClients = new Map<string, CloudWatchLogsClient>();

  private getLogsClient(region: string): CloudWatchLogsClient {
    let client = this.regionalLogsClients.get(region);
    if (!client) {
      client = new CloudWatchLogsClient({ region });
      this.regionalLogsClients.set(region, client);
    }
    return client;
  }

  async getTenantLogs(
    infra: TenantInfrastructureConfig,
    options?: {
      component?: string;
      limit?: number;
      startTime?: Date;
      endTime?: Date;
      filterPattern?: string;
    },
  ): Promise<TenantLogEvent[]> {
    const client = this.getLogsClient(infra.awsRegion || 'ap-southeast-2');
    const limit = options?.limit ?? 50;
    const logGroups: { name: string; component: string }[] = [];

    const comp = options?.component ?? 'all';

    if (comp === 'all' || comp === 'api') {
      if (infra.apiFunctionName) {
        logGroups.push({
          name: `/aws/lambda/${infra.apiFunctionName}`,
          component: 'API Lambda',
        });
      }
    }

    if (comp === 'all' || comp === 'worker') {
      const stage = infra.stage;
      const regionClean = (infra.awsRegion || 'apsoutheast2').replace(/-/g, '');
      logGroups.push({
        name: `/aws/lambda/${stage}-${regionClean}-${infra.tenantSlug}-clm-AiWorkerFunctionF702F54B-mcb3TSs4YbTD`,
        component: 'AI Worker',
      });
      logGroups.push({
        name: `/aws/lambda/${stage}-${regionClean}-${infra.tenantSlug}-clm-NotificationWorkerWorker-Jm5bersK5Wbn`,
        component: 'Notification Worker',
      });
    }

    const events: TenantLogEvent[] = [];

    for (const group of logGroups) {
      try {
        const command = new FilterLogEventsCommand({
          logGroupName: group.name,
          limit,
          startTime: options?.startTime ? options.startTime.getTime() : undefined,
          endTime: options?.endTime ? options.endTime.getTime() : undefined,
          filterPattern: options?.filterPattern,
        });
        const res = await client.send(command);
        for (const ev of res.events ?? []) {
          events.push({
            eventId: ev.eventId ?? String(Math.random()),
            timestamp: ev.timestamp ? new Date(ev.timestamp).toISOString() : new Date().toISOString(),
            message: ev.message ?? '',
            logStreamName: ev.logStreamName,
            component: group.component,
          });
        }
      } catch (err: any) {
        this.logger.debug(`Could not filter logs for ${group.name}: ${err?.message}`);
      }
    }

    return events.sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
    );
  }
}
