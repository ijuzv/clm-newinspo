import { resolveLambdaDatabaseEnv } from '@clm/admin-database';
import { NestFactory } from '@nestjs/core';
import type { Handler, SQSEvent } from 'aws-lambda';
import { ScheduledJobProcessorService } from './app/worker-app.module.js';

let processorPromise: Promise<ScheduledJobProcessorService> | undefined;

async function getProcessor(): Promise<ScheduledJobProcessorService> {
  if (!processorPromise) {
    processorPromise = (async () => {
      await resolveLambdaDatabaseEnv();
      const { WorkerAppModule } = await import('./app/worker-app.module.js');
      const app = await NestFactory.createApplicationContext(WorkerAppModule, {
        logger: ['error', 'warn', 'log'],
      });
      return app.get(ScheduledJobProcessorService);
    })().catch((err) => {
      processorPromise = undefined;
      throw err;
    });
  }
  return processorPromise;
}

export const handler: Handler<SQSEvent> = async (event) => {
  const processor = await getProcessor();
  const batchItemFailures: { itemIdentifier: string }[] = [];

  for (const record of event.Records) {
    try {
      await processor.processMessage(record.body);
    } catch (err) {
      console.error('Scheduled job failed', err);
      batchItemFailures.push({ itemIdentifier: record.messageId });
    }
  }

  return { batchItemFailures };
};
