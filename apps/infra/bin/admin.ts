#!/usr/bin/env node
import { App } from 'aws-cdk-lib';
import { AdminStack } from '../lib/admin-stack.js';
import { primaryRegion } from '../lib/regions.config.js';
import { adminStackId, stageEnv, stages } from '../utils/stages.js';

const ADMIN_LAMBDA = '../../dist/apps/admin-api-lambda';
const ADMIN_WEB = '../../dist/apps/admin-web';
const NOTIFICATION_WORKER_LAMBDA = '../../dist/apps/notification-worker-lambda';

const app = new App();
const region = process.env.REGION ?? primaryRegion;
const deployStage = process.env.ENV;
const stageList =
  deployStage && stages.includes(deployStage as (typeof stages)[number])
    ? [deployStage as (typeof stages)[number]]
    : [...stages];

for (const stage of stageList) {
  new AdminStack(app, adminStackId(stage, region), {
    stageName: stage,
    lambdaAssetPath: ADMIN_LAMBDA,
    workerLambdaAssetPath: NOTIFICATION_WORKER_LAMBDA,
    webAssetPath: ADMIN_WEB,
    env: stageEnv(stage, region),
  });
}

app.synth();
