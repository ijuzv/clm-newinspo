import { createHmac, timingSafeEqual } from 'node:crypto';
import type { DocusealCallbackEvent } from './esign.types.js';

const WEBHOOK_MAX_SKEW_MS = 1000 * 60 * 5;

export function verifyDocusealHmacSignature(
  rawBody: Buffer,
  signatureHeader: string | undefined,
  webhookSecret: string,
  sharedSecretFallback?: string,
): boolean {
  if (signatureHeader?.includes('.')) {
    const [timestamp, hex] = signatureHeader.split('.');
    if (!timestamp || !hex) return false;
    const ts = Number(timestamp);
    if (
      !Number.isFinite(ts) ||
      Math.abs(Date.now() - ts * 1000) > WEBHOOK_MAX_SKEW_MS
    ) {
      return false;
    }
    const expected = createHmac('sha256', webhookSecret)
      .update(`${timestamp}.${rawBody.toString('utf8')}`)
      .digest('hex');
    const a = Buffer.from(hex);
    const b = Buffer.from(expected);
    return a.length === b.length && timingSafeEqual(a, b);
  }
  if (!signatureHeader && sharedSecretFallback && webhookSecret) {
    try {
      const a = Buffer.from(sharedSecretFallback);
      const b = Buffer.from(webhookSecret);
      return a.length === b.length && timingSafeEqual(a, b);
    } catch {
      return false;
    }
  }
  if (sharedSecretFallback && signatureHeader === sharedSecretFallback) {
    return true;
  }
  return false;
}

export function signCallbackBody(
  rawBody: string,
  secret: string,
): { header: string; timestamp: number } {
  const timestamp = Math.floor(Date.now() / 1000);
  const hex = createHmac('sha256', secret)
    .update(`${timestamp}.${rawBody}`)
    .digest('hex');
  return { header: `${timestamp}.${hex}`, timestamp };
}

export async function postDocusealCallback(input: {
  callbackUrl: string;
  callbackSecret: string;
  payload: DocusealCallbackEvent;
}): Promise<void> {
  const rawBody = JSON.stringify(input.payload);
  const { header } = signCallbackBody(rawBody, input.callbackSecret);
  await fetch(input.callbackUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Docuseal-Signature': header,
    },
    body: rawBody,
  });
}
