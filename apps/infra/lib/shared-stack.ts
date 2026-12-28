import { CfnOutput, Fn, RemovalPolicy, Stack, type StackProps } from 'aws-cdk-lib';
import * as ec2 from 'aws-cdk-lib/aws-ec2';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as secretsmanager from 'aws-cdk-lib/aws-secretsmanager';
import type { Construct } from 'constructs';
import { Database } from './constructs/database.js';
import { Network } from './constructs/network.js';
import { stackExportName } from '../utils/stages.js';
import { applyStandardTags } from '../utils/tags.js';

export interface SharedStackProps extends StackProps {
  stageName: string;
  region: string;
}

/** Per stage + region: shared VPC + admin Aurora + shared S3 bucket. */
export class SharedStack extends Stack {
  readonly vpc: ec2.IVpc;
  readonly lambdaSecurityGroup: ec2.ISecurityGroup;
  readonly databaseSecurityGroup: ec2.ISecurityGroup;
  readonly adminSecret: secretsmanager.ISecret;
  readonly adminEndpoint: string;
  readonly sharedBucket: s3.IBucket;

  constructor(scope: Construct, id: string, props: SharedStackProps) {
    super(scope, id, props);

    applyStandardTags(this, {
      stageName: props.stageName,
      tenantId: 'shared',
    });




    const network = new Network(this, 'Network', {
      stage: props.stageName,
      region: props.region,
    });

    const database = new Database(this, 'Database', {
      client: 'admin',
      stageName: props.stageName,
      vpc: network.vpc,
      databaseSecurityGroup: network.databaseSecurityGroup,
      defaultDatabaseName: 'clm_admin',
    });

    const isProd = props.stageName === 'prod';

    this.sharedBucket = new s3.Bucket(this, 'SharedBucket', {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      encryption: s3.BucketEncryption.S3_MANAGED,
      enforceSSL: true,
      versioned: false,
      removalPolicy: isProd ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
      autoDeleteObjects: !isProd,
      cors: [
        {
          allowedHeaders: ['*'],
          allowedMethods: [
            s3.HttpMethods.GET,
            s3.HttpMethods.PUT,
            s3.HttpMethods.POST,
            s3.HttpMethods.DELETE,
            s3.HttpMethods.HEAD,
          ],
          allowedOrigins: isProd
            ? ['https://*.sstcloud.app', 'https://sstcloud.app']
            : [
                'http://localhost:*',
                'http://127.0.0.1:*',
                'https://*.sstcloud.app',
                'https://sstcloud.app',
              ],
          exposedHeaders: ['ETag', 'x-amz-request-id', 'x-amz-id-2'],
          maxAge: 3000,
        },
      ],
    });

    this.vpc = network.vpc;
    this.lambdaSecurityGroup = network.lambdaSecurityGroup;
    this.databaseSecurityGroup = network.databaseSecurityGroup;
    this.adminSecret = database.secret;
    this.adminEndpoint = database.cluster.clusterEndpoint.hostname;

    const exp = (suffix: string) =>
      stackExportName(props.stageName, props.region, suffix);

    new CfnOutput(this, 'VpcId', {
      value: network.vpc.vpcId,
      exportName: exp('vpc-id'),
    });
    new CfnOutput(this, 'PrivateSubnetIds', {
      value: Fn.join(
        ',',
        network.vpc.privateSubnets.map((s) => s.subnetId),
      ),
      exportName: exp('private-subnet-ids'),
    });
    new CfnOutput(this, 'PublicSubnetIds', {
      value: Fn.join(
        ',',
        network.vpc.publicSubnets.map((s) => s.subnetId),
      ),
      exportName: exp('public-subnet-ids'),
    });
    new CfnOutput(this, 'AvailabilityZones', {
      value: Fn.join(',', network.vpc.availabilityZones),
      exportName: exp('azs'),
    });
    new CfnOutput(this, 'LambdaSgId', {
      value: network.lambdaSecurityGroup.securityGroupId,
      exportName: exp('lambda-sg-id'),
    });
    new CfnOutput(this, 'DatabaseSgId', {
      value: network.databaseSecurityGroup.securityGroupId,
      exportName: exp('database-sg-id'),
    });
    new CfnOutput(this, 'AdminDbSecretArn', {
      value: database.secret.secretArn,
      exportName: exp('admin-db-secret-arn'),
    });
    new CfnOutput(this, 'AdminDbHost', {
      value: this.adminEndpoint,
      exportName: exp('admin-db-host'),
    });
    new CfnOutput(this, 'SharedBucketName', {
      value: this.sharedBucket.bucketName,
      exportName: exp('shared-bucket-name'),
    });
    new CfnOutput(this, 'SharedBucketArn', {
      value: this.sharedBucket.bucketArn,
      exportName: exp('shared-bucket-arn'),
    });
  }
}
