import type { Request } from 'express';

export type RequestWithRawBody = Request & { rawBody?: Buffer };

/** Raw bytes for HMAC verification (must match what DocuSeal signed). */
export function readRequestRawBody(req: RequestWithRawBody): Buffer {
  if (req.rawBody) {
    return req.rawBody;
  }
  if (Buffer.isBuffer(req.body)) {
    return req.body;
  }
  if (typeof req.body === 'string') {
    return Buffer.from(req.body);
  }
  return Buffer.from(JSON.stringify(req.body ?? {}));
}
