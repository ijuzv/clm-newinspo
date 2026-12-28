import type { SigningRole } from './esign.types.js';

export type EsignProvider = 'docuseal' | 'docusign';

export type EsignWebhookKind =
  | 'opened'
  | 'completed'
  | 'declined'
  | 'expired'
  | 'envelope-completed';

export type EsignSignerInput = {
  role: SigningRole;
  name: string;
  email: string;
  routingOrder: number;
  clientUserId: string;
};

export type CreateEnvelopeInput = {
  pdf: Buffer;
  fileName: string;
  subject: string;
  /** When true, DocuSeal clones the template and swaps in the signed PDF. */
  preferSigned: boolean;
  signers: EsignSignerInput[];
  /** This connector's webhook URL; DocuSign sends per-envelope events here. */
  webhookUrl?: string;
};

export type CreateSigningSessionInput = {
  envelopeId: string;
  role: SigningRole;
  name: string;
  email: string;
  clientUserId: string;
  returnUrl: string;
};

export type VerifyWebhookInput = {
  raw: Buffer;
  headers: Record<string, string | string[] | undefined>;
  config: Record<string, unknown>;
};

export type ParsedWebhook = {
  envelopeId: string;
  eventId: string;
  kind: EsignWebhookKind;
  role?: SigningRole;
};

/** Vendor-agnostic e-sign port. Adobe later = another adapter. */
export interface EsignConnector {
  readonly provider: EsignProvider;
  createEnvelope(input: CreateEnvelopeInput): Promise<{ envelopeId: string }>;
  createSigningSession(
    input: CreateSigningSessionInput,
  ): Promise<{ redirectUrl: string }>;
  downloadSignedPdf(envelopeId: string): Promise<Buffer>;
  voidEnvelope(envelopeId: string, reason: string): Promise<void>;
  verifyWebhook(input: VerifyWebhookInput): boolean;
  parseWebhook(raw: Buffer): ParsedWebhook;
}

export type ResolvedEsignConnector = {
  id: string;
  provider: EsignProvider;
  config: Record<string, unknown>;
};

export interface EsignConnectorResolver {
  getDefault(): Promise<ResolvedEsignConnector>;
  getById(id: string): Promise<ResolvedEsignConnector | null>;
}

export interface EsignPdfSourcePort {
  loadPdf(input: {
    contractSubmissionId: string;
    preferSigned: boolean;
  }): Promise<{ buffer: Buffer; fileName: string }>;
}
