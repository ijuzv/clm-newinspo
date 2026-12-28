import type * as ec2 from 'aws-cdk-lib/aws-ec2';
import type * as s3 from 'aws-cdk-lib/aws-s3';
import type * as secretsmanager from 'aws-cdk-lib/aws-secretsmanager';

export interface SharedContext {
  vpc: ec2.IVpc;
  lambdaSecurityGroup: ec2.ISecurityGroup;
  databaseSecurityGroup: ec2.ISecurityGroup;
  adminSecret: secretsmanager.ISecret;
  adminEndpoint: string;
  sharedBucket: s3.IBucket;
}
