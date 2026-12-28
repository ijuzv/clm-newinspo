import { adminFetch } from '../../../lib/api.js';

export interface TenantInfrastructure {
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

export function fetchTenantInfrastructure(
  slug: string,
  stage = 'dev',
) {
  return adminFetch<TenantInfrastructure>(
    `/admin/tenants/${slug}/infrastructure?stage=${stage}`,
  );
}

export function updateTenantInfrastructure(
  slug: string,
  data: Partial<TenantInfrastructure>,
  stage = 'dev',
) {
  return adminFetch<TenantInfrastructure>(
    `/admin/tenants/${slug}/infrastructure?stage=${stage}`,
    {
      method: 'PUT',
      body: JSON.stringify(data),
    },
  );
}
