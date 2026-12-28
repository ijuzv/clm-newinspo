import { createHmac, timingSafeEqual } from 'node:crypto';

/** DocuSign Connect HMAC is SHA256 over the raw POST body, then Base64. */
export function verifyDocusignConnectHmac(
  raw: Buffer | string,
  signature: string,
  hmacKey: string,
): boolean {
  const bytes = Buffer.isBuffer(raw) ? raw : Buffer.from(raw, 'utf8');
  const computed = createHmac('sha256', hmacKey).update(bytes).digest('base64');
  try {
    const a = Buffer.from(signature, 'base64');
    const b = Buffer.from(computed, 'base64');
    return a.length === b.length && timingSafeEqual(a, b);
  } catch {
    return false;
  }
}
