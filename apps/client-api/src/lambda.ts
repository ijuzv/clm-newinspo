import {
  resolveLambdaAppSecrets,
  resolveLambdaDatabaseEnv,
} from '@clm/admin-database';
import { NestFactory, type INestApplication } from '@nestjs/core';
import { ExpressAdapter } from '@nestjs/platform-express';
import serverlessExpress from '@codegenie/serverless-express';
import type { Handler } from 'aws-lambda';
import express from 'express';
import { attachEsignRawBodyRoutes } from './app/esign/attach-raw-body-routes.js';
import { parseClmCronEvent, CLM_CRON_JOB } from './app/cron/clm-cron-event.js';

let bootstrapPromise: Promise<{
  httpHandler: Handler;
  nestApp: INestApplication;
}> | undefined;

async function bootstrap(): Promise<{
  httpHandler: Handler;
  nestApp: INestApplication;
}> {
  if (!bootstrapPromise) {
    bootstrapPromise = (async () => {
      await Promise.all([
        resolveLambdaDatabaseEnv(),
        resolveLambdaAppSecrets(),
      ]);
      const { AppModule } = await import('./app/app.module.js');
      const expressApp = express();
      attachEsignRawBodyRoutes(expressApp);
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
      const httpHandler = serverlessExpress({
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
      return { httpHandler, nestApp };
    })().catch((err) => {
      bootstrapPromise = undefined;
      throw err;
    });
  }
  return bootstrapPromise;
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function runClmCron(
  job: string,
  event: unknown,
): Promise<unknown> {
  const { nestApp } = await bootstrap();
  switch (job) {
    case CLM_CRON_JOB.TENANT_CAPACITY_RECONCILE: {
      const { ReconcileTenantCapacityJob } = await import(
        './app/cron/jobs/reconcile-tenant-capacity.job.js'
      );
      return nestApp.get(ReconcileTenantCapacityJob).run();
    }
    case CLM_CRON_JOB.INITIATE_ONLINE_FINAL: {
      const formId =
        event && typeof event === 'object'
          ? String((event as { formId?: unknown }).formId ?? '').trim()
          : '';
      if (!formId || !UUID_RE.test(formId)) {
        console.error(
          `initiate-online-final: missing or invalid formId=${formId || '(empty)'}`,
        );
        return { ok: false, reason: 'invalid_formId' };
      }
      const { EsignCallbackWorkflowService } = await import(
        './app/esign/esign-callback-workflow.service.js'
      );
      await nestApp
        .get(EsignCallbackWorkflowService)
        .tryInitiateOnlineFinalCountersignature(formId);
      return { ok: true, formId };
    }
    default:
      throw new Error(`Unknown clmCronJob: ${job}`);
  }
}

export const handler: Handler = async (event, context, callback) => {
  const cronJob = parseClmCronEvent(event);
  if (cronJob) {
    return runClmCron(cronJob, event);
  }

  const { httpHandler } = await bootstrap();
  return httpHandler(event, context, callback);
};
