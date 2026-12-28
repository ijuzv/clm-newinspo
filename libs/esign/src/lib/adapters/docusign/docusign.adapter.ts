import type {
  CreateEnvelopeInput,
  CreateSigningSessionInput,
  EsignConnector,
  ParsedWebhook,
  VerifyWebhookInput,
} from '../../esign.connector.js';
import { roleFromClientUserId, roleFromSubmitterLabel } from '../../esign.roles.js';
import { EsignError, type SigningRole } from '../../esign.types.js';
import { DocusignClient } from './docusign.client.js';
import { verifyDocusignConnectHmac } from './docusign.hmac.js';

export { verifyDocusignConnectHmac } from './docusign.hmac.js';

function str(config: Record<string, unknown>, key: string): string {
  const v = config[key];
  return typeof v === 'string' ? v.trim() : '';
}

function header(
  headers: Record<string, string | string[] | undefined>,
  name: string,
): string | undefined {
  const v = headers[name] ?? headers[name.toLowerCase()];
  return Array.isArray(v) ? v[0] : v;
}

export class DocusignAdapter implements EsignConnector {
  readonly provider = 'docusign' as const;
  private readonly client: DocusignClient;
  private readonly config: Record<string, unknown>;

  constructor(connectorId: string, config: Record<string, unknown>) {
    this.config = config;
    this.client = new DocusignClient(connectorId, config);
  }

  createEnvelope(input: CreateEnvelopeInput) {
    return this.client.createEnvelopeFromPdf(input).then((envelopeId) => ({
      envelopeId,
    }));
  }

  createSigningSession(input: CreateSigningSessionInput) {
    return this.client.createRecipientView(input).then((redirectUrl) => ({
      redirectUrl,
    }));
  }

  downloadSignedPdf(envelopeId: string) {
    return this.client.downloadCombinedPdf(envelopeId);
  }

  voidEnvelope(envelopeId: string, reason: string) {
    return this.client.voidEnvelope(envelopeId, reason);
  }

  verifyWebhook(input: VerifyWebhookInput): boolean {
    const signature = header(input.headers, 'x-docusign-signature-1');
    const accountHeader = header(input.headers, 'x-docusign-accountid');
    const hmacKey = str(this.config, 'webhookHmacKey');
    const accountId = str(this.config, 'accountId');
    const connectId = str(this.config, 'connectConfigurationId');
    if (!signature || !hmacKey) return false;
    if (accountHeader && accountId && accountHeader !== accountId) return false;

    let parsed: { configurationId?: unknown } = {};
    try {
      parsed = JSON.parse(input.raw.toString('utf8')) as {
        configurationId?: unknown;
      };
    } catch {
      return false;
    }
    if (connectId && String(parsed.configurationId ?? '') !== connectId) {
      return false;
    }
    return verifyDocusignConnectHmac(input.raw, signature, hmacKey);
  }

  parseWebhook(raw: Buffer): ParsedWebhook {
    const payload = JSON.parse(raw.toString('utf8')) as {
      event?: string;
      configurationId?: unknown;
      data?: DocusignWebhookData;
    };
    const envelopeId = payload.data?.envelopeId;
    if (!envelopeId) {
      throw new EsignError('DocuSign webhook missing envelopeId', 'VALIDATION');
    }
    const event = payload.event ?? '';
    const recipientId =
      payload.data?.recipientId != null ? String(payload.data.recipientId) : '';
    return {
      envelopeId,
      eventId: `${event}:${envelopeId}:${recipientId}:${payload.configurationId ?? ''}`,
      kind: mapDocusignEvent(event),
      role: resolveDocusignRole(event, payload.data),
    };
  }
}

type DocusignWebhookSigner = {
  email?: string;
  roleName?: string;
  clientUserId?: string;
  recipientId?: string;
  status?: string;
};

type DocusignWebhookData = {
  envelopeId?: string;
  recipientId?: string;
  envelopeSummary?: {
    recipients?: { signers?: DocusignWebhookSigner[] };
  };
};

function mapDocusignEvent(event: string): ParsedWebhook['kind'] {
  const normalized = event.trim().toLowerCase().replace(/_/g, '-');
  if (normalized === 'recipient-completed') return 'completed';
  if (normalized === 'envelope-completed') return 'envelope-completed';
  if (
    normalized === 'recipient-declined' ||
    normalized === 'envelope-declined'
  ) {
    return 'declined';
  }
  if (
    normalized === 'recipient-autoresponded' ||
    normalized === 'recipient-delivered'
  ) {
    return 'opened';
  }
  return 'opened';
}

function resolveDocusignRole(
  event: string,
  data: DocusignWebhookData | undefined,
): SigningRole | undefined {
  const normalized = event.trim().toLowerCase().replace(/_/g, '-');
  const signers = data?.envelopeSummary?.recipients?.signers ?? [];
  const recipientId =
    data?.recipientId != null ? String(data.recipientId) : '';

  let match: DocusignWebhookSigner | undefined;
  if (recipientId) {
    match = signers.find((s) => String(s.recipientId ?? '') === recipientId);
  }
  if (
    !match &&
    (normalized === 'recipient-completed' || normalized === 'recipient-declined')
  ) {
    const want =
      normalized === 'recipient-declined' ? 'declined' : 'completed';
    match =
      signers.find((s) => (s.status ?? '').toLowerCase() === want) ??
      signers[0];
  }
  if (!match) return undefined;
  return (
    roleFromClientUserId(match.clientUserId) ??
    roleFromSubmitterLabel(match.roleName) ??
    undefined
  );
}
