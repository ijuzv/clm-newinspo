import * as cdk from 'aws-cdk-lib';
import * as ec2 from 'aws-cdk-lib/aws-ec2';
import * as events from 'aws-cdk-lib/aws-events';
import * as targets from 'aws-cdk-lib/aws-events-targets';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as secretsmanager from 'aws-cdk-lib/aws-secretsmanager';
import * as sqs from 'aws-cdk-lib/aws-sqs';
import * as iam from 'aws-cdk-lib/aws-iam';
import { Duration } from 'aws-cdk-lib';
import { Construct } from 'constructs';
import { join } from 'node:path';

export interface NotificationWorkerProps {
  client: string;
  stageName: string;
  vpc: ec2.IVpc;
  lambdaSecurityGroup: ec2.ISecurityGroup;
  databaseSecret: secretsmanager.ISecret;
  databaseEndpoint: string;
  lambdaAssetPath: string;
  workerPlane: 'admin' | 'tenant';
  clientSlug?: string;
  globalDatabaseSecret?: secretsmanager.ISecret;
  globalDatabaseEndpoint?: string;
  sesRegion?: string;
}

export class NotificationWorker extends Construct {
  readonly function: lambda.Function;
  readonly deadLetterQueue: sqs.Queue;

  constructor(scope: Construct, id: string, props: NotificationWorkerProps) {
    super(scope, id);

    this.deadLetterQueue = new sqs.Queue(this, 'Dlq', {
      retentionPeriod: Duration.days(14),
    });

    const env: Record<string, string> = {
      DATABASE_HOST: props.databaseEndpoint,
      DATABASE_SECRET_ARN: props.databaseSecret.secretArn,
      WORKER_PLANE: props.workerPlane,
      NODE_ENV: 'production',
      NOTIFICATION_MAX_RETRIES: '5',
      NOTIFICATION_SES_ENABLED: 'true',
      NOTIFICATION_SES_REGION:
        props.sesRegion ??
        process.env.NOTIFICATION_SES_REGION ??
        cdk.Stack.of(this).region ??
        'ap-southeast-2',
      ENV: props.stageName,
    };

    if (props.workerPlane === 'tenant') {
      env.CLIENT_SLUG = props.clientSlug ?? props.client;
      if (props.globalDatabaseSecret && props.globalDatabaseEndpoint) {
        env.GLOBAL_DATABASE_HOST = props.globalDatabaseEndpoint;
        env.GLOBAL_DATABASE_SECRET_ARN = props.globalDatabaseSecret.secretArn;
      }
    } else {
      env.GLOBAL_DATABASE_HOST = props.databaseEndpoint;
      env.GLOBAL_DATABASE_SECRET_ARN = props.databaseSecret.secretArn;
    }

    this.function = new lambda.Function(this, 'WorkerFunction', {
      runtime: lambda.Runtime.NODEJS_22_X,
      handler: 'main.handler',
      code: lambda.Code.fromAsset(join(process.cwd(), props.lambdaAssetPath)),
      memorySize: 512,
      timeout: Duration.minutes(5),
      vpc: props.vpc,
      vpcSubnets: { subnetType: ec2.SubnetType.PRIVATE_WITH_EGRESS },
      securityGroups: [props.lambdaSecurityGroup],
      environment: env,
      deadLetterQueue: this.deadLetterQueue,
      deadLetterQueueEnabled: true,
    });

    props.databaseSecret.grantRead(this.function);
    if (props.globalDatabaseSecret) {
      props.globalDatabaseSecret.grantRead(this.function);
    }

    this.function.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ['ses:SendEmail', 'ses:SendRawEmail'],
        resources: ['*'],
      }),
    );

    new events.Rule(this, 'Schedule', {
      schedule: events.Schedule.rate(Duration.minutes(1)),
      targets: [new targets.LambdaFunction(this.function)],
    });

    new cdk.CfnOutput(this, 'NotificationWorkerArn', {
      value: this.function.functionArn,
    });
  }
}
