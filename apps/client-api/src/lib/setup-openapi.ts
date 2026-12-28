import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { apiReference } from '@scalar/nestjs-api-reference';
import type { Request, Response } from 'express';

export function setupOpenApi(
  app: INestApplication,
  globalPrefix = 'api',
): void {
  const config = new DocumentBuilder()
    .setTitle('CLM Client API')
    .setDescription(
      'Contract Lifecycle Management Client REST API. Authorize with the Better Auth session token (cookie value only). FE still uses Cookie; docs may use Authorization: Bearer.',
    )
    .setVersion('1.0')
    .addBearerAuth(
      {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'Session',
        description:
          'Paste the better-auth.session_token value only (no cookie name, no Bearer prefix).',
      },
      'bearer',
    )
    .addCookieAuth('better-auth.session_token')
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup(`${globalPrefix}/swagger`, app, document, {
    swaggerOptions: {
      persistAuthorization: true,
      withCredentials: true,
    },
  });

  app.use(`/${globalPrefix}/swagger-json`, (_req: Request, res: Response) => {
    res.json(document);
  });
  app.use(
    `/${globalPrefix}/docs`,
    apiReference({
      spec: { url: `/${globalPrefix}/swagger-json` },
      authentication: { preferredSecurityScheme: 'bearer' },
      defaultHttpClient: {
        targetKey: 'node',
        clientKey: 'axios',
      },
      metaData: {
        title: 'CLM Client API',
        description: 'Contract Lifecycle Management Client REST API',
      },
    }),
  );
}
