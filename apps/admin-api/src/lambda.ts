import {
  resolveLambdaAppSecrets,
  resolveLambdaDatabaseEnv,
} from '@clm/admin-database';
import { NestFactory } from '@nestjs/core';
import { ExpressAdapter } from '@nestjs/platform-express';
import serverlessExpress from '@codegenie/serverless-express';
import type { Handler } from 'aws-lambda';
import express from 'express';

let bootstrapPromise: Promise<Handler> | undefined;

async function bootstrap(): Promise<Handler> {
  if (!bootstrapPromise) {
    bootstrapPromise = (async () => {
      await Promise.all([
        resolveLambdaDatabaseEnv(),
        resolveLambdaAppSecrets(),
      ]);
      const { AppModule } = await import('./app/app.module.js');
      const expressApp = express();
      const nestApp = await NestFactory.create(
        AppModule,
        new ExpressAdapter(expressApp),
        { bodyParser: false },
      );
      nestApp.enableCors({ origin: true, credentials: true });
      nestApp.setGlobalPrefix('api');
      await nestApp.init();
      // Default binaryTypes are only image/*; without this, ZIP/PDF bodies are
      // toString('utf8')'d → U+FFFD corruption (Windows: "zip is invalid").
      return serverlessExpress({
        app: expressApp,
        binarySettings: {
          contentTypes: [
            'image/*',
            'application/zip',
            'application/octet-stream',
            'application/pdf',
          ],
        },
      });
    })().catch((err) => {
      bootstrapPromise = undefined;
      throw err;
    });
  }
  return bootstrapPromise;
}

export const handler: Handler = async (event, context, callback) => {
  const server = await bootstrap();
  return server(event, context, callback);
};
