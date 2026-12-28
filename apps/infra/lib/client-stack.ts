import { Duration, Stack, type StackProps } from 'aws-cdk-lib';
import * as cloudwatch from 'aws-cdk-lib/aws-cloudwatch';
import type { Construct } from 'constructs';
import { AiWorker } from './constructs/ai-worker.js';
import { Api } from './constructs/api.js';
import { Database } from './constructs/database.js';
import { DatabaseMigrate } from './constructs/database-migrate.js';
import { NotificationWorker } from './constructs/notification-worker.js';
import { ScheduledJobsWorker } from './constructs/scheduled-jobs-worker.js';
import { Storage } from './constructs/storage.js';
import { Web } from './constructs/web.js';
import {
  clientApiHost,
  clientWebHost,
  customDomainEnabled,
  getStageDomains,
} from './domains.config.js';
import { importSharedContext } from './shared-imports.js';
import type { SharedContext } from './shared-context.js';
import type { Stage } from '../utils/stages.js';
import { applyStandardTags } from '../utils/tags.js';

export interface ClientStackProps extends StackProps {
  client: string;
  stageName: string;
  /** Omit when deploying via bin/clients/{slug}.ts (imports CloudFormation exports). */
  shared?: SharedContext;
  lambdaAssetPath: string;
  workerLambdaAssetPath?: string;
  scheduledJobsWorkerLambdaAssetPath?: string;
  aiWorkerAssetPath?: string;
  webAssetPath: string;
  clientSlug?: string;
  bedrockRegion?: string;
  bedrockInferenceProfileArn?: string;
  bedrockModelTools?: string;
}

/** Per client: tenant DB, documents S3, client API + SPA (imports shared VPC). */
export class ClientStack extends Stack {
  constructor(scope: Construct, id: string, props: ClientStackProps) {
    super(scope, id, props);

    applyStandardTags(this, {
      stageName: props.stageName,
      tenantId: props.clientSlug ?? props.client,
    });




    const shared =
      props.shared ??
      importSharedContext(this, props.stageName, Stack.of(this).region);

    const stage = props.stageName as Stage;
    const region = Stack.of(this).region;
    const domains = getStageDomains(this, stage);
    const useDomain =
      customDomainEnabled(stage, region, { client: props.client }) && domains;
    const beCertArn = domains?.beCertArns[region];

    const webHostname = useDomain
      ? clientWebHost(stage, props.client)
      : undefined;
    const apiHostname = useDomain
      ? clientApiHost(stage, props.client)
      : undefined;

    const database = new Database(this, 'Database', {
      client: props.client,
      stageName: props.stageName,
      vpc: shared.vpc,
      databaseSecurityGroup: shared.databaseSecurityGroup,
    });

    const storage = new Storage(this, 'Storage', {
      client: props.client,
      stageName: props.stageName,
    });

    const migrate = new DatabaseMigrate(this, 'DatabaseMigrate', {
      plane: 'client',
      vpc: shared.vpc,
      lambdaSecurityGroup: shared.lambdaSecurityGroup,
      databaseSecret: database.secret,
      databaseEndpoint: database.cluster.clusterEndpoint.hostname,
      databaseName: 'clm',
    });
    migrate.node.addDependency(database);

    let scheduledJobs: ScheduledJobsWorker | undefined;
    let scheduledJobsConfig:
      | {
          queueArn: string;
          schedulerRoleArn: string;
          scheduleGroupName: string;
        }
      | undefined;

    if (props.scheduledJobsWorkerLambdaAssetPath) {
      scheduledJobs = new ScheduledJobsWorker(this, 'ScheduledJobsWorker', {
        client: props.client,
        stageName: props.stageName,
        vpc: shared.vpc,
        lambdaSecurityGroup: shared.lambdaSecurityGroup,
        databaseSecret: database.secret,
        databaseEndpoint: database.cluster.clusterEndpoint.hostname,
        lambdaAssetPath: props.scheduledJobsWorkerLambdaAssetPath,
        clientSlug: props.clientSlug,
        globalDatabaseSecret: shared.adminSecret,
        globalDatabaseEndpoint: shared.adminEndpoint,
        webOrigin: webHostname ? `https://${webHostname}` : undefined,
      });
      scheduledJobs.node.addDependency(migrate.resource);
      scheduledJobsConfig = {
        queueArn: scheduledJobs.outputs.queueArn,
        schedulerRoleArn: scheduledJobs.outputs.schedulerToSqsRole.roleArn,
        scheduleGroupName: scheduledJobs.outputs.scheduleGroupName,
      };
    }

    const bedrockInferenceProfileArn =
      props.bedrockInferenceProfileArn ??
      props.bedrockModelTools ??
      process.env.BEDROCK_MODEL_TOOLS ??
      process.env.BEDROCK_INFERENCE_PROFILE_ARN ??
      'au.anthropic.claude-haiku-4-5-20251001-v1:0';

    const aiWorker = new AiWorker(this, 'AiWorker', {
      client: props.client,
      stageName: props.stageName,
      vpc: shared.vpc,
      lambdaSecurityGroup: shared.lambdaSecurityGroup,
      databaseSecret: database.secret,
      databaseEndpoint: database.cluster.clusterEndpoint.hostname,
      documentsBucket: storage.bucket,
      assetPath: props.aiWorkerAssetPath,
      bedrockRegion: props.bedrockRegion,
      bedrockInferenceProfileArn,
    });
    aiWorker.node.addDependency(migrate.resource);

    const api = new Api(this, 'Api', {
      client: props.client,
      stageName: props.stageName,
      vpc: shared.vpc,
      lambdaSecurityGroup: shared.lambdaSecurityGroup,
      databaseSecret: database.secret,
      databaseEndpoint: database.cluster.clusterEndpoint.hostname,
      globalDatabaseSecret: shared.adminSecret,
      globalDatabaseEndpoint: shared.adminEndpoint,
      documentsBucket: storage.bucket,
      lambdaAssetPath: props.lambdaAssetPath,
      clientSlug: props.clientSlug,
      scheduledJobs: scheduledJobsConfig,
      documentProcessorQueue: aiWorker.documentQueue,
      bedrockRegion: props.bedrockRegion,
      bedrockInferenceProfileArn,
      domain:
        useDomain && webHostname && apiHostname && beCertArn
          ? {
              apiHostname,
              webHostname,
              beZoneName: domains.beZoneName,
              beHostedZoneId: domains.beHostedZoneId,
              beCertArn,
            }
          : undefined,
    });
    api.node.addDependency(migrate.resource);
    shared.sharedBucket.grantRead(api.apiFunction);
    api.apiFunction.addEnvironment(
      'GUIDE_MEDIA_BUCKET',
      shared.sharedBucket.bucketName,
    );

    // Worker starts Online final CP on the API Lambda (secrets + S3 live there).
    if (scheduledJobs) {
      scheduledJobs.function.addEnvironment(
        'CLIENT_API_FUNCTION_ARN',
        api.apiFunction.functionArn,
      );
      api.apiFunction.grantInvoke(scheduledJobs.function);
    }

    if (props.workerLambdaAssetPath) {
      const worker = new NotificationWorker(this, 'NotificationWorker', {
        client: props.client,
        stageName: props.stageName,
        vpc: shared.vpc,
        lambdaSecurityGroup: shared.lambdaSecurityGroup,
        databaseSecret: database.secret,
        databaseEndpoint: database.cluster.clusterEndpoint.hostname,
        lambdaAssetPath: props.workerLambdaAssetPath,
        workerPlane: 'tenant',
        clientSlug: props.clientSlug,
        globalDatabaseSecret: shared.adminSecret,
        globalDatabaseEndpoint: shared.adminEndpoint,
        sesRegion: this.region,
      });
      worker.node.addDependency(migrate.resource);
    }

    new Web(this, 'Web', {
      client: props.client,
      stageName: props.stageName,
      webAssetPath: props.webAssetPath,
      domain:
        useDomain && webHostname
          ? {
              hostname: webHostname,
              feZoneName: domains.feZoneName,
              feHostedZoneId: domains.feHostedZoneId,
              feCertArnUsEast1: domains.feCertArnUsEast1,
            }
          : undefined,
    });

    // Baseline CloudWatch Alarms for Tenant Stack
    new cloudwatch.Alarm(this, 'AuroraCpuAlarm', {
      alarmName: `clm-${props.stageName}-${props.client}-aurora-cpu`,
      metric: database.cluster.metricCPUUtilization({ period: Duration.minutes(5) }),
      threshold: 80,
      evaluationPeriods: 2,
      comparisonOperator: cloudwatch.ComparisonOperator.GREATER_THAN_OR_EQUAL_TO_THRESHOLD,
      alarmDescription: `Aurora CPU utilization exceeded 80% for ${props.client}`,
    });

    new cloudwatch.Alarm(this, 'AuroraAcuAlarm', {
      alarmName: `clm-${props.stageName}-${props.client}-aurora-acu`,
      metric: database.cluster.metricServerlessDatabaseCapacity({ period: Duration.minutes(5) }),
      threshold: 1.0,
      evaluationPeriods: 2,
      comparisonOperator: cloudwatch.ComparisonOperator.GREATER_THAN_OR_EQUAL_TO_THRESHOLD,
      alarmDescription: `Aurora Serverless ACU hit maximum capacity for ${props.client}`,
    });

    new cloudwatch.Alarm(this, 'Api5xxAlarm', {
      alarmName: `clm-${props.stageName}-${props.client}-api-5xx`,
      metric: new cloudwatch.Metric({
        namespace: 'AWS/ApiGateway',
        metricName: '5XX',
        dimensionsMap: { ApiId: api.httpApi.apiId, Stage: '$default' },
        period: Duration.minutes(5),
        statistic: 'Sum',
      }),
      threshold: 5,
      evaluationPeriods: 1,
      comparisonOperator: cloudwatch.ComparisonOperator.GREATER_THAN_OR_EQUAL_TO_THRESHOLD,
      alarmDescription: `API Gateway 5XX errors detected for ${props.client}`,
    });

    new cloudwatch.Alarm(this, 'DocDlqMessagesAlarm', {
      alarmName: `clm-${props.stageName}-${props.client}-doc-dlq`,
      metric: new cloudwatch.Metric({
        namespace: 'AWS/SQS',
        metricName: 'ApproximateNumberOfMessagesVisible',
        dimensionsMap: { QueueName: `${props.client}-${props.stageName}-doc-dlq` },
        period: Duration.minutes(5),
        statistic: 'Maximum',
      }),
      threshold: 1,
      evaluationPeriods: 1,
      comparisonOperator: cloudwatch.ComparisonOperator.GREATER_THAN_OR_EQUAL_TO_THRESHOLD,
      alarmDescription: `Document DLQ contains unprocessed messages for ${props.client}`,
    });
  }
}
