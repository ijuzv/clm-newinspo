#!/usr/bin/env node
import { App } from 'aws-cdk-lib';
import { ClientStack } from '../../lib/client-stack.js';
import { clientStackId, stageEnv, stages } from '../../utils/stages.js';

const CLIENT = 'dhofar';
const REGION = 'ap-southeast-2';
const CLIENT_LAMBDA = '../../dist/apps/client-api-lambda';
const CLIENT_WEB = '../../dist/apps/client-web';
const NOTIFICATION_WORKER_LAMBDA = '../../dist/apps/notification-worker-lambda';
const SCHEDULED_JOBS_WORKER_LAMBDA =
  '../../dist/apps/scheduled-jobs-worker-lambda';
const AI_WORKER_LAMBDA = '../../apps/ai-worker';

const app = new App();
const deployStage = process.env.ENV;
const stageList =
  deployStage && stages.includes(deployStage as (typeof stages)[number])
    ? [deployStage as (typeof stages)[number]]
    : [...stages];

for (const stage of stageList) {
  new ClientStack(app, clientStackId(stage, REGION, CLIENT), {
    client: CLIENT,
    stageName: stage,
    lambdaAssetPath: CLIENT_LAMBDA,
    workerLambdaAssetPath: NOTIFICATION_WORKER_LAMBDA,
    scheduledJobsWorkerLambdaAssetPath: SCHEDULED_JOBS_WORKER_LAMBDA,
    aiWorkerAssetPath: AI_WORKER_LAMBDA,
    webAssetPath: CLIENT_WEB,
    clientSlug: CLIENT,
    env: stageEnv(stage, REGION),
  });
}

app.synth();
