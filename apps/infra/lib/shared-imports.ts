import { Fn } from 'aws-cdk-lib';
import * as ec2 from 'aws-cdk-lib/aws-ec2';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as secretsmanager from 'aws-cdk-lib/aws-secretsmanager';
import type { Construct } from 'constructs';
import type { SharedContext } from './shared-context.js';
import { stackExportName } from '../utils/stages.js';

export function importSharedContext(
  scope: Construct,
  stage: string,
  region: string,
): SharedContext {
  const exp = (suffix: string) => stackExportName(stage, region, suffix);
  const idSuffix = `${stage}-${region}`;

  const vpcId = Fn.importValue(exp('vpc-id'));
  const privateSubnetsExport = Fn.importValue(exp('private-subnet-ids'));
  const publicSubnetsExport = Fn.importValue(exp('public-subnet-ids'));
  const azsExport = Fn.importValue(exp('azs'));

  const privateSubnetIds = [
    Fn.select(0, Fn.split(',', privateSubnetsExport)),
    Fn.select(1, Fn.split(',', privateSubnetsExport)),
  ];
  const publicSubnetIds = [
    Fn.select(0, Fn.split(',', publicSubnetsExport)),
    Fn.select(1, Fn.split(',', publicSubnetsExport)),
  ];
  const availabilityZones = [
    Fn.select(0, Fn.split(',', azsExport)),
    Fn.select(1, Fn.split(',', azsExport)),
  ];

  const vpc = ec2.Vpc.fromVpcAttributes(scope, `ImportedVpc-${idSuffix}`, {
    vpcId,
    availabilityZones,
    privateSubnetIds,
    publicSubnetIds,
  });

  const lambdaSecurityGroup = ec2.SecurityGroup.fromSecurityGroupId(
    scope,
    `ImportedLambdaSg-${idSuffix}`,
    Fn.importValue(exp('lambda-sg-id')),
    { mutable: false },
  );

  const databaseSecurityGroup = ec2.SecurityGroup.fromSecurityGroupId(
    scope,
    `ImportedDatabaseSg-${idSuffix}`,
    Fn.importValue(exp('database-sg-id')),
    { mutable: false },
  );

  const adminSecret = secretsmanager.Secret.fromSecretCompleteArn(
    scope,
    `ImportedAdminSecret-${idSuffix}`,
    Fn.importValue(exp('admin-db-secret-arn')),
  );

  const adminEndpoint = Fn.importValue(exp('admin-db-host'));

  const sharedBucketArn = Fn.importValue(exp('shared-bucket-arn'));
  const sharedBucketName = Fn.importValue(exp('shared-bucket-name'));
  const sharedBucket = s3.Bucket.fromBucketAttributes(
    scope,
    `ImportedSharedBucket-${idSuffix}`,
    {
      bucketArn: sharedBucketArn,
      bucketName: sharedBucketName,
    },
  );

  return {
    vpc,
    lambdaSecurityGroup,
    databaseSecurityGroup,
    adminSecret,
    adminEndpoint,
    sharedBucket,
  };
}
