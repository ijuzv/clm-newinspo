/**
 * Run: pnpm exec tsx apps/client-api/src/app/user-management/common/classify-api-error.check.ts
 */
import assert from 'node:assert/strict';
import { HttpException, HttpStatus } from '@nestjs/common';
import { classifyApiFailure } from './classify-api-error.js';

const denied = classifyApiFailure(
  new HttpException('No permission for this RFP tab', HttpStatus.FORBIDDEN),
  true,
);
assert.equal(denied.code, 'FORBIDDEN');
assert.equal(denied.status, 403);
assert.equal(denied.message, 'No permission for this RFP tab');

const bucket = classifyApiFailure(
  new HttpException('STORAGE_BUCKET_NAME is not configured', HttpStatus.SERVICE_UNAVAILABLE),
  true,
);
assert.equal(bucket.code, 'S3_NOT_CONFIGURED');
assert.equal(bucket.message, 'STORAGE_BUCKET_NAME is not configured');

const missing = classifyApiFailure(
  { name: 'NoSuchKey', message: 'The specified key does not exist.' },
  true,
);
assert.equal(missing.code, 'S3_NOT_FOUND');
assert.equal(missing.status, 404);
assert.equal(missing.message, 'The file was not found in storage.');

const gateway = classifyApiFailure(
  { name: 'Error', message: 'API Gateway integration timeout', $metadata: { httpStatusCode: 504 } },
  true,
);
assert.equal(gateway.code, 'API_GATEWAY_TIMEOUT');
assert.equal(gateway.status, 504);

const database = classifyApiFailure(
  { name: 'PrismaClientInitializationError', message: "Can't reach database server at db:5432" },
  false,
);
assert.equal(database.code, 'DATABASE_ERROR');
assert.match(database.message, /database/);
assert.match(database.message, /5432/);

const network = classifyApiFailure(
  { code: 'ECONNREFUSED', message: 'connect ECONNREFUSED 10.0.0.1:443' },
  true,
);
assert.equal(network.code, 'NETWORK_ERROR');
assert.equal(network.status, 503);

const ai = classifyApiFailure(
  new HttpException(
    'Bedrock is off. Set BEDROCK_ENABLED=true and configure AWS credentials, then restart client-api.',
    HttpStatus.SERVICE_UNAVAILABLE,
  ),
  true,
);
assert.equal(ai.code, 'AI_UNAVAILABLE');
assert.match(ai.message, /Bedrock is off/);

console.log('classify-api-error ok');
