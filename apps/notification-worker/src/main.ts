import { NestFactory } from '@nestjs/core';
import { WorkerAppModule } from './app/worker-app.module.js';
import { OutboxPollerService } from './app/outbox-poller.service.js';

async function bootstrap() {
  const app = await NestFactory.createApplicationContext(WorkerAppModule);
  const poller = app.get(OutboxPollerService);
  const result = await poller.poll();
  console.log('Notification worker poll:', result);
  await app.close();
}

bootstrap().catch((error) => {
  console.error(error);
  process.exit(1);
});
