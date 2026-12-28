import { Injectable } from '@nestjs/common';
import { AdminPrismaService } from '@clm/admin-database';
import { ClientsService } from '../clients/clients.service.js';

export interface TenantInfrastructureConfig {
  clientId: string;
  tenantSlug: string;
  stage: string;
  awsRegion: string;
  ecsClusterName?: string;
  ecsServiceName?: string;
  apiGatewayId?: string;
  apiGatewayStage: string;
  apiFunctionName?: string;
  dbClusterIdentifier?: string;
  s3BucketName?: string;
  sqsQueueName?: string;
  sqsDlqName?: string;
  cloudfrontDistributionId?: string;
  bedrockInferenceProfileArn?: string;
  databaseSecretArn?: string;
  applicationSecretArn?: string;
}

@Injectable()
export class InfrastructureRegistryService {
  constructor(
    private readonly db: AdminPrismaService,
    private readonly clients: ClientsService,
  ) {}

  async getTenantInfrastructure(
    tenantSlug: string,
    stage = 'dev',
  ): Promise<TenantInfrastructureConfig> {
    const client = await this.clients.findBySlug(tenantSlug);

    const record = client
      ? await this.db.tenantInfrastructure.findUnique({
          where: {
            clientId_stage: {
              clientId: client.id,
              stage,
            },
          },
        })
      : null;

    // Missing client/registry is empty mapping, not a 404.
    const region = record?.awsRegion ?? client?.region ?? 'ap-southeast-2';
    const slug = client?.slug ?? tenantSlug;

    return {
      clientId: client?.id ?? '',
      tenantSlug: slug,
      stage,
      awsRegion: region,
      ecsClusterName: record?.ecsClusterName ?? `${slug}-${stage}-cluster`,
      ecsServiceName: record?.ecsServiceName ?? `${slug}-${stage}-service`,
      apiGatewayId: record?.apiGatewayId ?? undefined,
      apiGatewayStage: record?.apiGatewayStage ?? '$default',
      apiFunctionName: record?.apiFunctionName ?? `${slug}-${stage}-api`,
      dbClusterIdentifier:
        record?.dbClusterIdentifier ?? `${slug}-${stage}-aurora`,
      s3BucketName: record?.s3BucketName ?? undefined,
      sqsQueueName: record?.sqsQueueName ?? `${slug}-${stage}-doc-queue`,
      sqsDlqName: record?.sqsDlqName ?? `${slug}-${stage}-doc-dlq`,
      cloudfrontDistributionId: record?.cloudfrontDistributionId ?? undefined,
      bedrockInferenceProfileArn:
        record?.bedrockInferenceProfileArn ?? undefined,
      databaseSecretArn: record?.databaseSecretArn ?? undefined,
      applicationSecretArn: record?.applicationSecretArn ?? undefined,
    };
  }

  async upsertTenantInfrastructure(
    tenantSlug: string,
    data: Partial<TenantInfrastructureConfig>,
    stage = 'dev',
  ) {
    const client = await this.clients.findBySlugOrThrow(tenantSlug);

    return this.db.tenantInfrastructure.upsert({
      where: {
        clientId_stage: {
          clientId: client.id,
          stage,
        },
      },
      create: {
        clientId: client.id,
        stage,
        awsRegion: data.awsRegion ?? client.region ?? 'ap-southeast-2',
        ecsClusterName: data.ecsClusterName,
        ecsServiceName: data.ecsServiceName,
        apiGatewayId: data.apiGatewayId,
        apiGatewayStage: data.apiGatewayStage ?? '$default',
        apiFunctionName: data.apiFunctionName,
        dbClusterIdentifier: data.dbClusterIdentifier,
        s3BucketName: data.s3BucketName,
        sqsQueueName: data.sqsQueueName,
        sqsDlqName: data.sqsDlqName,
        cloudfrontDistributionId: data.cloudfrontDistributionId,
        bedrockInferenceProfileArn: data.bedrockInferenceProfileArn,
        databaseSecretArn: data.databaseSecretArn,
        applicationSecretArn: data.applicationSecretArn,
      },
      update: {
        awsRegion: data.awsRegion,
        ecsClusterName: data.ecsClusterName,
        ecsServiceName: data.ecsServiceName,
        apiGatewayId: data.apiGatewayId,
        apiGatewayStage: data.apiGatewayStage,
        apiFunctionName: data.apiFunctionName,
        dbClusterIdentifier: data.dbClusterIdentifier,
        s3BucketName: data.s3BucketName,
        sqsQueueName: data.sqsQueueName,
        sqsDlqName: data.sqsDlqName,
        cloudfrontDistributionId: data.cloudfrontDistributionId,
        bedrockInferenceProfileArn: data.bedrockInferenceProfileArn,
        databaseSecretArn: data.databaseSecretArn,
        applicationSecretArn: data.applicationSecretArn,
      },
    });
  }
}
