import { createHmac, timingSafeEqual } from 'node:crypto';
import type { SigningRole } from './esign.types.js';

export interface SigningTokenClaims {
  /** contractSignatures.id */
  contractSignatureId: string;
  role: SigningRole;
  block: 'level' | 'final';
  /** Opaque level key when block === 'level' */
  levelKey?: string | null;
  exp: number;
}

export interface LinkTtlConfig {
  approverDays: number;
  witnessDays: number;
  primaryDays: number;
  secondaryDays: number;
}

const DEFAULT_TTL: LinkTtlConfig = {
  approverDays: 30,
  witnessDays: 30,
  primaryDays: 30,
  secondaryDays: 30,
};

export function linkTtlFromEnv(
  env: NodeJS.ProcessEnv = process.env,
): LinkTtlConfig {
  const num = (key: string, fallback: number) => {
    const v = Number(env[key]);
    return Number.isFinite(v) && v > 0 ? v : fallback;
  };
  return {
    approverDays: num('ESIGN_APPROVER_LINK_TTL_DAYS', DEFAULT_TTL.approverDays),
    witnessDays: num('ESIGN_WITNESS_LINK_TTL_DAYS', DEFAULT_TTL.witnessDays),
    primaryDays: num('ESIGN_PRIMARY_LINK_TTL_DAYS', DEFAULT_TTL.primaryDays),
    secondaryDays: num(
      'ESIGN_SECONDARY_LINK_TTL_DAYS',
      DEFAULT_TTL.secondaryDays,
    ),
  };
}

export function ttlMsForRole(
  role: SigningRole,
  ttl: LinkTtlConfig = DEFAULT_TTL,
): number {
  const days =
    role === 'approver'
      ? ttl.approverDays
      : role === 'witness'
        ? ttl.witnessDays
        : role === 'primary'
          ? ttl.primaryDays
          : ttl.secondaryDays;
  return days * 24 * 60 * 60 * 1000;
}

function b64url(input: string | Buffer): string {
  return Buffer.from(input).toString('base64url');
}

function sign(payloadB64: string, secret: string): string {
  return createHmac('sha256', secret).update(payloadB64).digest('base64url');
}

export function generateSigningToken(input: {
  contractSignatureId: string;
  role: SigningRole;
  block: 'level' | 'final';
  levelKey?: string | null;
  secret: string;
  ttlMs: number;
}): { token: string; expiresAt: Date } {
  const expiresAt = new Date(Date.now() + input.ttlMs);
  const claims: SigningTokenClaims = {
    contractSignatureId: input.contractSignatureId,
    role: input.role,
    block: input.block,
    levelKey: input.levelKey ?? null,
    exp: Math.floor(expiresAt.getTime() / 1000),
  };
  const payloadB64 = b64url(JSON.stringify(claims));
  const sig = sign(payloadB64, input.secret);
  return { token: `${payloadB64}.${sig}`, expiresAt };
}

const VALID_ROLES: SigningRole[] = [
  'approver',
  'witness',
  'primary',
  'secondary',
];

export function verifySigningToken(
  token: string,
  secret: string,
): SigningTokenClaims | null {
  const [payloadB64, sig] = token.split('.');
  if (!payloadB64 || !sig) return null;

  const expected = sign(payloadB64, secret);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;

  try {
    const claims = JSON.parse(
      Buffer.from(payloadB64, 'base64url').toString('utf8'),
    ) as SigningTokenClaims;
    if (
      !claims.contractSignatureId ||
      !claims.role ||
      !claims.block ||
      !claims.exp
    ) {
      return null;
    }
    if (claims.exp * 1000 < Date.now()) return null;
    if (!VALID_ROLES.includes(claims.role)) return null;
    if (claims.block !== 'level' && claims.block !== 'final') return null;
    return claims;
  } catch {
    return null;
  }
}
