import * as cr from 'aws-cdk-lib/custom-resources';
import * as ecr_assets from 'aws-cdk-lib/aws-ecr-assets';
import * as ec2 from 'aws-cdk-lib/aws-ec2';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as secretsmanager from 'aws-cdk-lib/aws-secretsmanager';
import { CustomResource, Duration, FileSystem } from 'aws-cdk-lib';
import { Construct } from 'constructs';
import { join } from 'node:path';

export interface DatabaseMigrateProps {
  plane: 'admin' | 'client';
  vpc: ec2.IVpc;
  lambdaSecurityGroup: ec2.ISecurityGroup;
  databaseSecret: secretsmanager.ISecret;
  databaseEndpoint: string;
  databaseName: string;
}

export class DatabaseMigrate extends Construct {
  readonly resource: CustomResource;

  constructor(scope: Construct, id: string, props: DatabaseMigrateProps) {
    super(scope, id);

    const repoRoot = join(process.cwd(), '../..');

    const artifactHash = [
      FileSystem.fingerprint(join(repoRoot, 'libs/admin-database/flyway/sql')),
      FileSystem.fingerprint(join(repoRoot, 'libs/client-database/flyway/sql')),
      FileSystem.fingerprint(join(repoRoot, 'apps/db-migrate-lambda')),
    ].join(':');

    const migrateFn = new lambda.DockerImageFunction(this, 'MigrateFn', {
      architecture: lambda.Architecture.X86_64,
      code: lambda.DockerImageCode.fromImageAsset(repoRoot, {
        file: 'apps/db-migrate-lambda/Dockerfile',
        platform: ecr_assets.Platform.LINUX_AMD64,
        exclude: [
          'cdk.out',
          'node_modules',
          '**/node_modules',
          '.git',
          '.nx',
          'dist',
          'apps/infra',
          'apps/admin-api',
          'apps/client-api',
          'apps/admin-web',
          'apps/client-web',
          '**/*.md',
          'coverage',
          'test-output',
        ],
      }),
      memorySize: 512,
      timeout: Duration.minutes(15),
      vpc: props.vpc,
      vpcSubnets: { subnetType: ec2.SubnetType.PRIVATE_WITH_EGRESS },
      securityGroups: [props.lambdaSecurityGroup],
      environment: {
        MIGRATION_PLANE: props.plane,
        DATABASE_HOST: props.databaseEndpoint,
        DATABASE_SECRET_ARN: props.databaseSecret.secretArn,
        DATABASE_NAME: props.databaseName,
        NODE_ENV: 'production',
      },
    });

    props.databaseSecret.grantRead(migrateFn);

    const provider = new cr.Provider(this, 'Provider', {
      onEventHandler: migrateFn,
    });

    this.resource = new CustomResource(this, 'Resource', {
      serviceToken: provider.serviceToken,
      properties: {
        artifactHash,
        plane: props.plane,
      },
    });
  }
}
