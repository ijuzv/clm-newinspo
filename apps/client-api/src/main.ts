import 'dotenv/config';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app/app.module.js';
import { setupOpenApi } from './lib/setup-openapi.js';
import { attachEsignRawBodyRoutes } from './app/esign/attach-raw-body-routes.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { bodyParser: false });
  attachEsignRawBodyRoutes(app.getHttpAdapter().getInstance());
  app.enableCors({
    origin: ['http://localhost:4200', 'http://127.0.0.1:4200'],
    credentials: true,
  });
  const globalPrefix = 'api';
  app.setGlobalPrefix(globalPrefix);
  setupOpenApi(app, globalPrefix);

  const port = process.env.PORT || 3000;
  await app.listen(port);
  Logger.log(`API: http://localhost:${port}/${globalPrefix}`);
  Logger.log(`Swagger: http://localhost:${port}/${globalPrefix}/swagger`);
  Logger.log(`Docs: http://localhost:${port}/${globalPrefix}/docs`);
}

bootstrap();
