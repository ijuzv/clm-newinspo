#!/usr/bin/env node
import 'dotenv/config';
import pg from 'pg';

const databaseUrl =
  process.env.GLOBAL_DATABASE_URL ??
  'postgresql://clm:clm@localhost:6081/clm_admin';

const client = new pg.Client({ connectionString: databaseUrl });

async function run() {
  await client.connect();

  // 1. Upsert Client 'acme'
  const clientRes = await client.query(
    `INSERT INTO "Client" (id, slug, name, status, region, "createdAt", "updatedAt")
     VALUES ('client_acme', 'acme', 'Acme Corporation', 'active', 'ap-southeast-2', NOW(), NOW())
     ON CONFLICT (slug) DO UPDATE SET name = 'Acme Corporation', status = 'active', region = 'ap-southeast-2', "updatedAt" = NOW()
     RETURNING id, slug, name`,
  );
  const clientId = clientRes.rows[0].id;
  console.log(`Mapped Client [${clientId}] slug: acme`);

  // 2. Upsert TenantInfrastructure for 'acme' (stage: dev and prod)
  for (const stage of ['dev', 'prod']) {
    await client.query(
      `INSERT INTO "TenantInfrastructure" (
        id, "clientId", stage, "awsRegion",
        "apiGatewayId", "apiGatewayStage", "apiFunctionName",
        "dbClusterIdentifier", "s3BucketName", "sqsQueueName", "sqsDlqName",
        "cloudfrontDistributionId", "createdAt", "updatedAt"
      ) VALUES (
        $1, $2, $3, 'ap-southeast-2',
        'vwuz395jdf', '$default', 'dev-apsoutheast2-acme-clm-ApiApiFunctionAA82C666-Sbc3Xa9WG6lP',
        'dev-apsoutheast2-acme-clm-databasepublicauroraclus-ckjo3nutjybq',
        'dev-apsoutheast2-acme-clm-storagedocumentsbucket59-y7puq5ehbndj',
        'dev-apsoutheast2-acme-clm-AiWorkerDocumentQueue2F988883-ZY6B7tW38Gak',
        'dev-apsoutheast2-acme-clm-AiWorkerDocDlq8C259FBF-cZUh0oWoCzof',
        'E2VGVR376SLQ7', NOW(), NOW()
      )
      ON CONFLICT ("clientId", stage) DO UPDATE SET
        "apiGatewayId" = EXCLUDED."apiGatewayId",
        "apiGatewayStage" = EXCLUDED."apiGatewayStage",
        "apiFunctionName" = EXCLUDED."apiFunctionName",
        "dbClusterIdentifier" = EXCLUDED."dbClusterIdentifier",
        "s3BucketName" = EXCLUDED."s3BucketName",
        "sqsQueueName" = EXCLUDED."sqsQueueName",
        "sqsDlqName" = EXCLUDED."sqsDlqName",
        "cloudfrontDistributionId" = EXCLUDED."cloudfrontDistributionId",
        "updatedAt" = NOW()`,
      [`infra_acme_${stage}`, clientId, stage],
    );
    console.log(`Mapped TenantInfrastructure for stage: ${stage}`);
  }

  // 3. Upsert ClientStack
  await client
    .query(
      `INSERT INTO "ClientStack" (
      id, "clientId", "applicationId", stage, "stackName", "apiUrl", "webUrl", region, status, "createdAt", "updatedAt"
    ) VALUES (
      'stack_acme_dev', $1, (SELECT id FROM "Application" LIMIT 1), 'dev',
      'dev-apsoutheast2-acme-clm',
      'https://acme-clm.dev-api.sstcloud.app/api',
      'https://acme-clm.dev.sstcloud.app',
      'ap-southeast-2', 'active', NOW(), NOW()
    )
    ON CONFLICT ("clientId", "applicationId", stage) DO UPDATE SET
      "stackName" = EXCLUDED."stackName",
      "apiUrl" = EXCLUDED."apiUrl",
      "webUrl" = EXCLUDED."webUrl",
      "updatedAt" = NOW()`,
      [clientId],
    )
    .catch(() => console.log('ClientStack skipped (no Application row yet)'));

  console.log(
    'Successfully connected Acme client with real AWS CloudFormation resources.',
  );
}

run()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => client.end());
