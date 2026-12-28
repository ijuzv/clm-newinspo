import { Stack, Tags, type StackProps } from 'aws-cdk-lib';
import { Stack, type StackProps } from 'aws-cdk-lib';
import type { Construct } from 'constructs';
import { Api } from './constructs/api.js';
import { DatabaseMigrate } from './constructs/database-migrate.js';
import { Web } from './constructs/web.js';
import {
  adminApiHost,
  adminWebHost,
  customDomainEnabled,
  getStageDomains,
} from './domains.config.js';
import { importSharedContext } from './shared-imports.js';
import type { SharedContext } from './shared-context.js';
import type { Stage } from '../utils/stages.js';
import { applyStandardTags } from '../utils/tags.js';

import { NotificationWorker } from './constructs/notification-worker.js';

export interface AdminStackProps extends StackProps {
  stageName: string;
  /** Omit when deploying via bin/admin.ts (imports CloudFormation exports). */
  shared?: SharedContext;
  lambdaAssetPath: string;
  workerLambdaAssetPath?: string;
  webAssetPath: string;
}

/** Stage singleton: admin-api + admin SPA (imports shared VPC + admin DB). */
export class AdminStack extends Stack {
  constructor(scope: Construct, id: string, props: AdminStackProps) {
    super(scope, id, props);

    Tags.of(this).add('Application', 'CLM');
    Tags.of(this).add('TenantId', 'admin');
    Tags.of(this).add('Environment', props.stageName);
    Tags.of(this).add('ManagedBy', 'CDK');
    applyStandardTags(this, {
      stageName: props.stageName,
      tenantId: 'admin',
    });




    const shared =
      props.shared ??
      importSharedContext(this, props.stageName, Stack.of(this).region);

    const stage = props.stageName as Stage;
    const region = Stack.of(this).region;
    const domains = getStageDomains(this, stage);
    const useDomain =
      customDomainEnabled(stage, region, { isAdmin: true }) && domains;
    const beCertArn = domains?.beCertArns[region];

    const webHostname = useDomain ? adminWebHost(stage, region) : undefined;
    const apiHostname = useDomain ? adminApiHost(stage, region) : undefined;

    const migrate = new DatabaseMigrate(this, 'DatabaseMigrate', {
      plane: 'admin',
      vpc: shared.vpc,
      lambdaSecurityGroup: shared.lambdaSecurityGroup,
      databaseSecret: shared.adminSecret,
      databaseEndpoint: shared.adminEndpoint,
      databaseName: 'clm_admin',
    });

    const api = new Api(this, 'Api', {
      client: 'admin',
      stageName: props.stageName,
      vpc: shared.vpc,
      lambdaSecurityGroup: shared.lambdaSecurityGroup,
      databaseSecret: shared.adminSecret,
      databaseEndpoint: shared.adminEndpoint,
      lambdaAssetPath: props.lambdaAssetPath,
      isAdmin: true,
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
    shared.sharedBucket.grantReadWrite(api.apiFunction);
    api.apiFunction.addEnvironment(
      'GUIDE_MEDIA_BUCKET',
      shared.sharedBucket.bucketName,
    );

    if (props.workerLambdaAssetPath) {
      const worker = new NotificationWorker(this, 'NotificationWorker', {
        client: 'admin',
        stageName: props.stageName,
        vpc: shared.vpc,
        lambdaSecurityGroup: shared.lambdaSecurityGroup,
        databaseSecret: shared.adminSecret,
        databaseEndpoint: shared.adminEndpoint,
        lambdaAssetPath: props.workerLambdaAssetPath,
        workerPlane: 'admin',
        sesRegion: this.region,
      });
      worker.node.addDependency(migrate.resource);
    }

    new Web(this, 'Web', {
      client: 'admin',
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
  }
}
