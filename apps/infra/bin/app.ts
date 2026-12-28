#!/usr/bin/env node
import { App } from 'aws-cdk-lib';
import { AdminStack } from '../lib/admin-stack.js';
import { ClientStack } from '../lib/client-stack.js';
import { activeRegions, clients } from '../lib/clients.config.js';
import { SharedStack } from '../lib/shared-stack.js';
import { OidcStack } from '../lib/oidc-stack.js';
import {
  adminStackId,
  clientStackId,
  sharedStackId,
  oidcStackId,
  stageEnv,
  stages,
} from '../utils/stages.js';

const ADMIN_LAMBDA = '../../dist/apps/admin-api-lambda';
const ADMIN_WEB = '../../dist/apps/admin-web';
const CLIENT_LAMBDA = '../../dist/apps/client-api-lambda';
const CLIENT_WEB = '../../dist/apps/client-web';
const NOTIFICATION_WORKER_LAMBDA = '../../dist/apps/notification-worker-lambda';
const SCHEDULED_JOBS_WORKER_LAMBDA =
  '../../dist/apps/scheduled-jobs-worker-lambda';
const AI_WORKER_LAMBDA = '../../apps/ai-worker';

const app = new App();
const deployTarget = process.env.DEPLOY_TARGET ?? 'all';
const filterClient = process.env.CLIENT;

const sharedByStageRegion = new Map<string, SharedStack>();

if (deployTarget === 'oidc') {
  for (const stage of stages) {
    const region = activeRegions()[0] ?? 'ap-southeast-2';
    new OidcStack(app, oidcStackId(stage, region), {
      githubOrg: 'sst-cloud-solutions',
      githubRepo: 'contract-lifecycle-management',
      stageName: stage,
      env: stageEnv(stage, region),
    });
  }
}

if (deployTarget === 'shared' || deployTarget === 'all') {
  for (const region of activeRegions()) {
    for (const stage of stages) {
      const stack = new SharedStack(app, sharedStackId(stage, region), {
        stageName: stage,
        region,
        env: stageEnv(stage, region),
      });
      sharedByStageRegion.set(`${stage}:${region}`, stack);
    }
  }
}

if (deployTarget === 'admin' || deployTarget === 'all') {
  for (const region of activeRegions()) {
    for (const stage of stages) {
      const shared = sharedByStageRegion.get(`${stage}:${region}`);
      if (!shared) {
        throw new Error(`Shared stack missing for ${stage} in ${region}`);
      }
      new AdminStack(app, adminStackId(stage, region), {
        stageName: stage,
        shared,
        lambdaAssetPath: ADMIN_LAMBDA,
        workerLambdaAssetPath: NOTIFICATION_WORKER_LAMBDA,
        webAssetPath: ADMIN_WEB,
        env: stageEnv(stage, region),
      });
    }
  }
}

if (deployTarget === 'client' || deployTarget === 'all') {
  const clientList =
    filterClient != null
      ? clients.filter((c) => c.slug === filterClient)
      : [...clients];

  if (filterClient != null && clientList.length === 0) {
    throw new Error(`Unknown client: ${filterClient}`);
  }

  for (const { slug, region } of clientList) {
    for (const stage of stages) {
      const shared = sharedByStageRegion.get(`${stage}:${region}`);
      if (!shared) {
        throw new Error(`Shared stack missing for ${stage} in ${region}`);
      }
      new ClientStack(app, clientStackId(stage, region, slug), {
        client: slug,
        stageName: stage,
        shared,
        lambdaAssetPath: CLIENT_LAMBDA,
        workerLambdaAssetPath: NOTIFICATION_WORKER_LAMBDA,
        scheduledJobsWorkerLambdaAssetPath: SCHEDULED_JOBS_WORKER_LAMBDA,
        aiWorkerAssetPath: AI_WORKER_LAMBDA,
        webAssetPath: CLIENT_WEB,
        clientSlug: slug,
        env: stageEnv(stage, region),
      });
    }
  }
}

app.synth();
