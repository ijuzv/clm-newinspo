import * as cdk from 'aws-cdk-lib';
import * as ec2 from 'aws-cdk-lib/aws-ec2';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as lambdaEventSources from 'aws-cdk-lib/aws-lambda-event-sources';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as secretsmanager from 'aws-cdk-lib/aws-secretsmanager';
import * as sqs from 'aws-cdk-lib/aws-sqs';
import { Duration } from 'aws-cdk-lib';
import { Construct } from 'constructs';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

export interface AiWorkerProps {
  client: string;
  stageName: string;
  vpc: ec2.IVpc;
  lambdaSecurityGroup: ec2.ISecurityGroup;
  databaseSecret: secretsmanager.ISecret;
  databaseEndpoint: string;
  documentsBucket: s3.IBucket;
  assetPath?: string;
  bedrockRegion?: string;
  bedrockSummaryModel?: string;
  bedrockEmbedModel?: string;
  bedrockInferenceProfileArn?: string;
}

export class AiWorker extends Construct {
  readonly documentQueue: sqs.Queue;
  readonly aiQueue: sqs.Queue;
  readonly function: lambda.DockerImageFunction;

  constructor(scope: Construct, id: string, props: AiWorkerProps) {
    super(scope, id);

    const docDlq = new sqs.Queue(this, 'DocDlq', {
      retentionPeriod: Duration.days(14),
    });
    this.documentQueue = new sqs.Queue(this, 'DocumentQueue', {
      visibilityTimeout: Duration.minutes(15),
      deadLetterQueue: { queue: docDlq, maxReceiveCount: 3 },
    });

    const aiDlq = new sqs.Queue(this, 'AiDlq', {
      retentionPeriod: Duration.days(14),
    });
    this.aiQueue = new sqs.Queue(this, 'AiQueue', {
      visibilityTimeout: Duration.minutes(15),
      deadLetterQueue: { queue: aiDlq, maxReceiveCount: 3 },
    });

    let resolvedAssetPath = props.assetPath
      ? resolve(process.cwd(), props.assetPath)
      : '';
    if (!resolvedAssetPath || !existsSync(resolvedAssetPath)) {
      if (existsSync(join(process.cwd(), 'apps/ai-worker'))) {
        resolvedAssetPath = join(process.cwd(), 'apps/ai-worker');
      } else if (existsSync(resolve(__dirname, '../../../../apps/ai-worker'))) {
        resolvedAssetPath = resolve(__dirname, '../../../../apps/ai-worker');
      } else if (existsSync(resolve(process.cwd(), '../ai-worker'))) {
        resolvedAssetPath = resolve(process.cwd(), '../ai-worker');
      }
    }


    const env: Record<string, string> = {
      DATABASE_HOST: props.databaseEndpoint,
      DATABASE_SECRET_ARN: props.databaseSecret.secretArn,
      DATABASE_NAME: 'clm',
      STORAGE_BUCKET_NAME: props.documentsBucket.bucketName,
      AI_PROCESSING_QUEUE_URL: this.aiQueue.queueUrl,
      BEDROCK_REGION:
        props.bedrockRegion ??
        process.env.BEDROCK_REGION ??
        cdk.Stack.of(this).region,
      BEDROCK_SUMMARY_MODEL:
        props.bedrockSummaryModel ??
        process.env.BEDROCK_SUMMARY_MODEL ??
        'us.amazon.nova-lite-v1:0',
      BEDROCK_EMBED_MODEL:
        props.bedrockEmbedModel ??
        process.env.BEDROCK_EMBED_MODEL ??
        'amazon.titan-embed-text-v2:0',
    };

    const rawInferenceProfile =
      props.bedrockInferenceProfileArn ??
      process.env.BEDROCK_INFERENCE_PROFILE_ARN;
    if (rawInferenceProfile) {
      if (rawInferenceProfile.startsWith('arn:aws:bedrock:')) {
        env.BEDROCK_INFERENCE_PROFILE_ARN = rawInferenceProfile;
      } else {
        const resourceName = rawInferenceProfile.startsWith('inference-profile/')
          ? rawInferenceProfile
          : `inference-profile/${rawInferenceProfile}`;
        env.BEDROCK_INFERENCE_PROFILE_ARN = cdk.Arn.format(
          {
            service: 'bedrock',
            resource: resourceName,
          },
          cdk.Stack.of(this),
        );
      }
    }

    this.function = new lambda.DockerImageFunction(this, 'Function', {
      code: lambda.DockerImageCode.fromImageAsset(resolvedAssetPath),
      memorySize: 2048,
      timeout: Duration.minutes(10),
      vpc: props.vpc,
      vpcSubnets: { subnetType: ec2.SubnetType.PRIVATE_WITH_EGRESS },
      securityGroups: [props.lambdaSecurityGroup],
      environment: env,
    });

    props.databaseSecret.grantRead(this.function);
    props.documentsBucket.grantRead(this.function);
    this.documentQueue.grantConsumeMessages(this.function);
    this.aiQueue.grantConsumeMessages(this.function);
    this.aiQueue.grantSendMessages(this.function);

    const account = cdk.Stack.of(this).account;
    this.function.addToRolePolicy(
      new iam.PolicyStatement({
        actions: [
          'bedrock:InvokeModel',
          'bedrock:InvokeModelWithResponseStream',
        ],
        resources: [
          'arn:aws:bedrock:*::foundation-model/*',
          `arn:aws:bedrock:*:${account}:inference-profile/*`,
          `arn:aws:bedrock:*:${account}:application-inference-profile/*`,
        ],
      }),
    );

    this.function.addEventSource(
      new lambdaEventSources.SqsEventSource(this.documentQueue, {
        batchSize: 1,
        reportBatchItemFailures: true,
      }),
    );
    this.function.addEventSource(
      new lambdaEventSources.SqsEventSource(this.aiQueue, {
        batchSize: 1,
        reportBatchItemFailures: true,
      }),
    );

    new cdk.CfnOutput(this, 'DocumentQueueUrl', {
      value: this.documentQueue.queueUrl,
    });
    new cdk.CfnOutput(this, 'DocumentQueueName', {
      value: this.documentQueue.queueName,
    });
    new cdk.CfnOutput(this, 'DocDlqName', {
      value: docDlq.queueName,
    });
    new cdk.CfnOutput(this, 'AiQueueUrl', {
      value: this.aiQueue.queueUrl,
    });
    new cdk.CfnOutput(this, 'AiQueueName', {
      value: this.aiQueue.queueName,
    });
    new cdk.CfnOutput(this, 'AiDlqName', {
      value: aiDlq.queueName,
    });
    new cdk.CfnOutput(this, 'AiWorkerFunctionName', {
      value: this.function.functionName,
    });
    new cdk.CfnOutput(this, 'DocumentQueueDlqArn', {
      value: docDlq.queueArn,
    });
  }
}
