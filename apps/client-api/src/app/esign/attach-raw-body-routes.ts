import express from 'express';

/** HMAC webhook/callback routes need unparsed body before express.json(). */
export function attachEsignRawBodyRoutes(http: express.Express) {
  const preserveRawBody = (
    req: express.Request & { rawBody?: Buffer },
    _res: express.Response,
    next: express.NextFunction,
  ) => {
    if (Buffer.isBuffer(req.body)) {
      req.rawBody = req.body;
    }
    next();
  };

  // DocuSign Connect includes envelope summary (~250kb+). Default raw limit is 100kb.
  const raw = express.raw({ type: '*/*', limit: '10mb' });

  http.use('/api/esign/webhooks', raw, preserveRawBody);
  http.use('/api/esign/callback', raw, preserveRawBody);
  http.use('/api/docuseal/callback', raw, preserveRawBody);

  http.use(express.json({ limit: '10mb' }));
}
