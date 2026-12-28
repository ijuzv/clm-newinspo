import { resolveLambdaDatabaseEnv } from '@clm/admin-database';
import { NestFactory } from '@nestjs/core';
import type { Handler } from 'aws-lambda';
import { OutboxPollerService } from './app/outbox-poller.service.js';

let pollerPromise: Promise<OutboxPollerService> | undefined;

async function getPoller(): Promise<OutboxPollerService> {
  if (!pollerPromise) {
    // Assign immediately so concurrent warm invokes share one init.
    pollerPromise = (async () => {
      await resolveLambdaDatabaseEnv();
      const { WorkerAppModule } = await import('./app/worker-app.module.js');
      const app = await NestFactory.createApplicationContext(WorkerAppModule, {
        logger: ['error', 'warn', 'log'],
      });
      return app.get(OutboxPollerService);
    })().catch((err) => {
      pollerPromise = undefined;
      throw err;
    });
  }
  return pollerPromise;
}

export const handler: Handler = async () => {
  const poller = await getPoller();
  const result = await poller.poll();
  return {
    statusCode: 200,
    body: JSON.stringify(result),
  };
};
