import * as acm from 'aws-cdk-lib/aws-certificatemanager';
import * as apigwv2 from 'aws-cdk-lib/aws-apigatewayv2';
import * as integrations from 'aws-cdk-lib/aws-apigatewayv2-integrations';
import * as ec2 from 'aws-cdk-lib/aws-ec2';
import * as events from 'aws-cdk-lib/aws-events';
import * as targets from 'aws-cdk-lib/aws-events-targets';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as secretsmanager from 'aws-cdk-lib/aws-secretsmanager';
import * as sqs from 'aws-cdk-lib/aws-sqs';
import { ArnFormat, CfnOutput, Duration, Stack } from 'aws-cdk-lib';
import { Construct } from 'constructs';
import { join } from 'node:path';
import { apiBaseUrl, authUrl } from '../domains.config.js';
import { aliasToApiGateway } from './dns-alias.js';

export interface ApiDomainProps {
  apiHostname: string;
  webHostname: string;
  beZoneName: string;
  beHostedZoneId: string;
  beCertArn: string;
}

export interface ApiProps {
  client: string;
  stageName: string;
  vpc: ec2.IVpc;
  lambdaSecurityGroup: ec2.ISecurityGroup;
  databaseSecret: secretsmanager.ISecret;
  databaseEndpoint: string;
  lambdaAssetPath: string;
  clientSlug?: string;
  isAdmin?: boolean;
  globalDatabaseSecret?: secretsmanager.ISecret;
  globalDatabaseEndpoint?: string;
  documentsBucket?: s3.IBucket;
  domain?: ApiDomainProps;
  /** EventBridge Scheduler → SQS for per-record timed jobs (tenant API only). */
  scheduledJobs?: {
    queueArn: string;
    schedulerRoleArn: string;
    scheduleGroupName: string;
  };
  documentProcessorQueue?: sqs.IQueue;
  bedrockRegion?: string;
  bedrockModelTools?: string;
  bedrockInferenceProfileArn?: string;
}


export class Api extends Construct {
  readonly httpApi: apigwv2.HttpApi;
  readonly apiFunction: lambda.Function;

  constructor(scope: Construct, id: string, props: ApiProps) {
    super(scope, id);

    // Managed in AWS Secrets Manager. We do NOT use generateSecretString here
    // because any change in template/env causes CloudFormation to wipe live secrets on stack update.
    const appSecrets = new secretsmanager.Secret(this, 'AppSecrets', {
      secretName: `${props.client}/${props.stageName}/app-secrets`,
      description:
        'Flat JSON key/value → Lambda process.env at cold start. Edit keys in AWS Secrets Manager.',
    });

    // Infra-only env. App secrets (auth, Gemini, API keys) come from APP_SECRETS_ARN.
    const env: Record<string, string> = {
      DATABASE_HOST: props.databaseEndpoint,
      DATABASE_SECRET_ARN: props.databaseSecret.secretArn,
      DATABASE_NAME: props.isAdmin ? 'clm_admin' : 'clm',
      NODE_ENV: 'production',
      ENV: props.stageName,
      APP_SECRETS_ARN: appSecrets.secretArn,
    };

    if (props.isAdmin) {
      env.GLOBAL_DATABASE_HOST = props.databaseEndpoint;
      env.GLOBAL_DATABASE_SECRET_ARN = props.databaseSecret.secretArn;
      env.GLOBAL_DATABASE_NAME = 'clm_admin';
    } else {
      env.CLIENT_SLUG = props.clientSlug ?? props.client;
      if (props.globalDatabaseSecret && props.globalDatabaseEndpoint) {
        env.GLOBAL_DATABASE_HOST = props.globalDatabaseEndpoint;
        env.GLOBAL_DATABASE_SECRET_ARN = props.globalDatabaseSecret.secretArn;
        env.GLOBAL_DATABASE_NAME = 'clm_admin';
      }
    }

    if (props.documentsBucket) {
      env.STORAGE_BUCKET_NAME = props.documentsBucket.bucketName;
    }

    if (props.scheduledJobs && !props.isAdmin) {
      env.SCHEDULER_ENABLED = 'true';
      env.SCHEDULED_JOBS_QUEUE_ARN = props.scheduledJobs.queueArn;
      env.SCHEDULER_TO_SQS_ROLE_ARN = props.scheduledJobs.schedulerRoleArn;
      env.SCHEDULER_GROUP_NAME = props.scheduledJobs.scheduleGroupName;
    }

    if (props.documentProcessorQueue) {
      env.DOC_PROCESSOR_QUEUE_URL = props.documentProcessorQueue.queueUrl;
    }

    const bedrockRegion =
      props.bedrockRegion ??
      process.env.BEDROCK_REGION ??
      Stack.of(this).region;
    const rawBedrockModel =
      props.bedrockInferenceProfileArn ??
      process.env.BEDROCK_INFERENCE_PROFILE_ARN ??
      props.bedrockModelTools ??
      process.env.BEDROCK_MODEL_TOOLS ??
      process.env.BEDROCK_MODEL_ID ??
      'us.amazon.nova-lite-v1:0';

    env.BEDROCK_ENABLED = 'true';
    env.BEDROCK_REGION = bedrockRegion;
    env.BEDROCK_MODEL_TOOLS = rawBedrockModel.startsWith('arn:aws:bedrock:')
      ? rawBedrockModel
      : rawBedrockModel.startsWith('inference-profile/')
      ? Stack.of(this).formatArn({
          service: 'bedrock',
          resource: rawBedrockModel,
        })
      : Stack.of(this).formatArn({
          service: 'bedrock',
          resource: `inference-profile/${rawBedrockModel}`,
        });

    if (props.domain) {
      const webOrigin = `https://${props.domain.webHostname}`;
      env.BETTER_AUTH_URL = authUrl(props.domain.apiHostname);
      env.AUTH_TRUSTED_ORIGINS = webOrigin;
      env.CLM_API_PUBLIC_URL = `https://${props.domain.apiHostname}`;
      if (props.isAdmin) {
        env.ADMIN_WEB_URL = webOrigin;
      } else {
        env.CLIENT_WEB_ORIGIN = webOrigin;
        env.CLM_APP_BASE_URL = webOrigin;
      }
    }

    const apiFunction = new lambda.Function(this, 'ApiFunction', {
      runtime: lambda.Runtime.NODEJS_22_X,
      handler: 'main.handler',
      code: lambda.Code.fromAsset(join(process.cwd(), props.lambdaAssetPath)),
      memorySize: 2048,
      // Hourly S3 Submissions sum may paginate; keep headroom over HTTP default.
      timeout: Duration.seconds(props.documentsBucket && !props.isAdmin ? 120 : 30),
      vpc: props.vpc,
      vpcSubnets: { subnetType: ec2.SubnetType.PRIVATE_WITH_EGRESS },
      securityGroups: [props.lambdaSecurityGroup],
      environment: env,
    });
    this.apiFunction = apiFunction;

    props.databaseSecret.grantRead(apiFunction);
    props.globalDatabaseSecret?.grantRead(apiFunction);
    appSecrets.grantRead(apiFunction);
    props.documentsBucket?.grantReadWrite(apiFunction);
    props.documentProcessorQueue?.grantSendMessages(apiFunction);

    // Tenant only: reconcile seats + S3 `{CLIENT_SLUG}/Submissions/` → usedBlobStorageBytes.
    if (!props.isAdmin && props.documentsBucket) {
      new events.Rule(this, 'TenantCapacityReconcileHourly', {
        description:
          'Hourly tenant capacity reconcile (seats + S3 Submissions usage)',
        schedule: events.Schedule.rate(Duration.hours(1)),
        targets: [
          new targets.LambdaFunction(apiFunction, {
            event: events.RuleTargetInput.fromObject({
              clmCronJob: 'tenant-capacity-reconcile',
            }),
          }),
        ],
      });
    }

    // Admin only: tenant DB secrets for guide sync + send embed jobs to tenant DocumentQueues.
    if (props.isAdmin) {
      apiFunction.addToRolePolicy(
        new iam.PolicyStatement({
          actions: ['secretsmanager:GetSecretValue', 'secretsmanager:DescribeSecret'],
          resources: [
            Stack.of(this).formatArn({
              service: 'secretsmanager',
              resource: 'secret',
              arnFormat: ArnFormat.COLON_RESOURCE_NAME,
              resourceName: `*/${props.stageName}/database*`,
            }),
          ],
        }),
      );
      apiFunction.addToRolePolicy(
        new iam.PolicyStatement({
          actions: ['sqs:GetQueueUrl', 'sqs:SendMessage', 'sqs:GetQueueAttributes'],
          resources: ['*'],
        }),
      );
    }

    const account = Stack.of(this).account;
    apiFunction.addToRolePolicy(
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

    if (props.scheduledJobs && !props.isAdmin) {
      const groupArn = `arn:aws:scheduler:${Stack.of(this).region}:${Stack.of(this).account}:schedule/${props.scheduledJobs.scheduleGroupName}/*`;
      apiFunction.addToRolePolicy(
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
      apiFunction.addToRolePolicy(
        new iam.PolicyStatement({
          actions: ['iam:PassRole'],
          resources: [props.scheduledJobs.schedulerRoleArn],
          conditions: {
            StringEquals: {
              'iam:PassedToService': 'scheduler.amazonaws.com',
            },
          },
        }),
      );
    }

    const httpApi = new apigwv2.HttpApi(this, 'HttpApi', {
      apiName: `${props.client}-api-${props.stageName}`,
      corsPreflight: props.domain
        ? {
            allowHeaders: [
              'Content-Type',
              'Authorization',
              'Cookie',
              'X-Requested-With',
            ],
            allowMethods: [
              apigwv2.CorsHttpMethod.GET,
              apigwv2.CorsHttpMethod.POST,
              apigwv2.CorsHttpMethod.PUT,
              apigwv2.CorsHttpMethod.PATCH,
              apigwv2.CorsHttpMethod.DELETE,
              apigwv2.CorsHttpMethod.OPTIONS,
              apigwv2.CorsHttpMethod.HEAD,
            ],
            allowOrigins: [`https://${props.domain.webHostname}`],
            allowCredentials: true,
            maxAge: Duration.days(1),
          }
        : undefined,
    });
    this.httpApi = httpApi;

    const integration = new integrations.HttpLambdaIntegration(
      'ApiIntegration',
      apiFunction,
    );

    httpApi.addRoutes({
      path: '/{proxy+}',
      methods: [apigwv2.HttpMethod.ANY],
      integration,
    });
    httpApi.addRoutes({
      path: '/',
      methods: [apigwv2.HttpMethod.ANY],
      integration,
    });

    let apiUrl = httpApi.apiEndpoint;

    if (props.domain) {
      const customDomain = new apigwv2.DomainName(this, 'CustomDomain', {
        domainName: props.domain.apiHostname,
        certificate: acm.Certificate.fromCertificateArn(
          this,
          'ApiCertificate',
          props.domain.beCertArn,
        ),
      });

      new apigwv2.ApiMapping(this, 'ApiMapping', {
        api: httpApi,
        domainName: customDomain,
        stage: httpApi.defaultStage!,
      });

      aliasToApiGateway(this, 'AliasRecord', {
        hostname: props.domain.apiHostname,
        zoneName: props.domain.beZoneName,
        hostedZoneId: props.domain.beHostedZoneId,
        regionalDomainName: customDomain.regionalDomainName,
        regionalHostedZoneId: customDomain.regionalHostedZoneId,
      });

      apiUrl = apiBaseUrl(props.domain.apiHostname);
    }

    new CfnOutput(this, 'ApiUrl', { value: apiUrl });
    new CfnOutput(this, 'AppSecretsArn', { value: appSecrets.secretArn });
    new CfnOutput(this, 'AppSecretsName', {
      value: appSecrets.secretName ?? '',
    });
    new CfnOutput(this, 'ApiGatewayId', { value: httpApi.apiId });
    new CfnOutput(this, 'ApiGatewayStage', {
      value: httpApi.defaultStage?.stageName ?? '$default',
    });
    new CfnOutput(this, 'ApiFunctionName', {
      value: apiFunction.functionName,
    });
    if (props.domain) {
      new CfnOutput(this, 'ApiHostname', {
        value: props.domain.apiHostname,
      });
      new CfnOutput(this, 'AuthUrl', {
        value: authUrl(props.domain.apiHostname),
      });
    }
  }
}
