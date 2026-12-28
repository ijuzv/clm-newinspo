import { resolveLambdaDatabaseEnv } from '@clm/admin-database';
import { NestFactory } from '@nestjs/core';
import { WorkerAppModule } from './app/worker-app.module.js';
import { ScheduledJobProcessorService } from './app/scheduled-job-processor.service.js';

async function main() {
  await resolveLambdaDatabaseEnv();
  const app = await NestFactory.createApplicationContext(WorkerAppModule, {
    logger: ['error', 'warn', 'log'],
  });
  const processor = app.get(ScheduledJobProcessorService);
  const sample = process.argv[2];
  if (!sample) {
    console.error('Usage: node main.js <json-message>');
    process.exit(1);
  }
  await processor.processMessage(sample);
  await app.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
