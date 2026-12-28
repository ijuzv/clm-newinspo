#!/usr/bin/env node
import { App } from 'aws-cdk-lib';
import { SharedStack } from '../lib/shared-stack.js';
import { primaryRegion } from '../lib/regions.config.js';
import { sharedStackId, stageEnv, stages } from '../utils/stages.js';

const app = new App();
const region = process.env.REGION ?? primaryRegion;

for (const stage of stages) {
  new SharedStack(app, sharedStackId(stage, region), {
    stageName: stage,
    region,
    env: stageEnv(stage, region),
  });
}

app.synth();
