import * as cdk from 'aws-cdk-lib';
import * as ec2 from 'aws-cdk-lib/aws-ec2';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as lambdaEventSources from 'aws-cdk-lib/aws-lambda-event-sources';
import * as scheduler from 'aws-cdk-lib/aws-scheduler';
import * as secretsmanager from 'aws-cdk-lib/aws-secretsmanager';
import * as sqs from 'aws-cdk-lib/aws-sqs';
import { Duration } from 'aws-cdk-lib';
import { Construct } from 'constructs';
import { join } from 'node:path';

export interface ScheduledJobsWorkerProps {
  client: string;
  stageName: string;
  vpc: ec2.IVpc;
  lambdaSecurityGroup: ec2.ISecurityGroup;
  databaseSecret: secretsmanager.ISecret;
  databaseEndpoint: string;
  lambdaAssetPath: string;
  clientSlug?: string;
  globalDatabaseSecret?: secretsmanager.ISecret;
  globalDatabaseEndpoint?: string;
  /** Public SPA origin for email CTAs, e.g. https://acme-clm.dev.sstcloud.app */
  webOrigin?: string;
}

export interface ScheduledJobsWorkerOutputs {
  queue: sqs.Queue;
  scheduleGroupName: string;
  schedulerToSqsRole: iam.Role;
  queueArn: string;
}

/** Per-client SQS + Scheduler target role + consumer Lambda for timed jobs. */
export class ScheduledJobsWorker extends Construct {
  readonly outputs: ScheduledJobsWorkerOutputs;
  readonly function: lambda.Function;

  constructor(scope: Construct, id: string, props: ScheduledJobsWorkerProps) {
    super(scope, id);

    const clientSlug = props.clientSlug ?? props.client;
    const scheduleGroupName = `clm-${clientSlug}-${props.stageName}`;

    const deadLetterQueue = new sqs.Queue(this, 'Dlq', {
      retentionPeriod: Duration.days(14),
    });

    const queue = new sqs.Queue(this, 'Queue', {
      visibilityTimeout: Duration.minutes(6),
      deadLetterQueue: {
        queue: deadLetterQueue,
        maxReceiveCount: 5,
      },
    });

    new scheduler.CfnScheduleGroup(this, 'ScheduleGroup', {
      name: scheduleGroupName,
    });

    const schedulerToSqsRole = new iam.Role(this, 'SchedulerToSqsRole', {
      assumedBy: new iam.ServicePrincipal('scheduler.amazonaws.com'),
    });
    queue.grantSendMessages(schedulerToSqsRole);

    const env: Record<string, string> = {
      DATABASE_HOST: props.databaseEndpoint,
      DATABASE_SECRET_ARN: props.databaseSecret.secretArn,
      DATABASE_NAME: 'clm',
      NODE_ENV: 'production',
      CLIENT_SLUG: clientSlug,
      ENV: props.stageName,
      SCHEDULED_JOBS_QUEUE_URL: queue.queueUrl,
      SCHEDULER_ENABLED: 'true',
      SCHEDULED_JOBS_QUEUE_ARN: queue.queueArn,
      SCHEDULER_TO_SQS_ROLE_ARN: schedulerToSqsRole.roleArn,
      SCHEDULER_GROUP_NAME: scheduleGroupName,
    };

    if (props.globalDatabaseSecret && props.globalDatabaseEndpoint) {
      env.GLOBAL_DATABASE_HOST = props.globalDatabaseEndpoint;
      env.GLOBAL_DATABASE_SECRET_ARN = props.globalDatabaseSecret.secretArn;
      env.GLOBAL_DATABASE_NAME = 'clm_admin';
    }

    if (props.webOrigin) {
      env.CLIENT_WEB_ORIGIN = props.webOrigin;
      env.CLM_APP_BASE_URL = props.webOrigin;
    }

    this.function = new lambda.Function(this, 'WorkerFunction', {
      runtime: lambda.Runtime.NODEJS_22_X,
      handler: 'main.handler',
      code: lambda.Code.fromAsset(join(process.cwd(), props.lambdaAssetPath)),
      memorySize: 1024,
      timeout: Duration.minutes(5),
      vpc: props.vpc,
      vpcSubnets: { subnetType: ec2.SubnetType.PRIVATE_WITH_EGRESS },
      securityGroups: [props.lambdaSecurityGroup],
      environment: env,
    });

    props.databaseSecret.grantRead(this.function);
    props.globalDatabaseSecret?.grantRead(this.function);

    const groupArn = `arn:aws:scheduler:${cdk.Stack.of(this).region}:${cdk.Stack.of(this).account}:schedule/${scheduleGroupName}/*`;
    this.function.addToRolePolicy(
      new iam.PolicyStatement({
        actions: [
          'scheduler:CreateSchedule',
          'scheduler:UpdateSchedule',
          'scheduler:DeleteSchedule',
          'scheduler:GetSchedule',
        ],
        resources: [groupArn],
      }),
    );
    this.function.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ['iam:PassRole'],
        resources: [schedulerToSqsRole.roleArn],
        conditions: {
          StringEquals: {
            'iam:PassedToService': 'scheduler.amazonaws.com',
          },
        },
      }),
    );

    this.function.addEventSource(
      new lambdaEventSources.SqsEventSource(queue, {
        batchSize: 1,
        reportBatchItemFailures: true,
      }),
    );

    this.outputs = {
      queue,
      scheduleGroupName,
      schedulerToSqsRole,
      queueArn: queue.queueArn,
    };

    new cdk.CfnOutput(this, 'ScheduledJobsQueueArn', {
      value: queue.queueArn,
    });
    new cdk.CfnOutput(this, 'ScheduledJobsWorkerArn', {
      value: this.function.functionArn,
    });
    new cdk.CfnOutput(this, 'SchedulerGroupName', {
      value: scheduleGroupName,
    });
  }
}
