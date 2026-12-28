import { createPrivateKey } from 'node:crypto';
import type {
  CreateEnvelopeInput,
  CreateSigningSessionInput,
} from '../../esign.connector.js';
import { EsignError } from '../../esign.types.js';

async function getDocusign() {
  const mod = await import('docusign-esign');
  const docusign = (mod as unknown as { default?: typeof mod }).default ?? mod;
  if (docusign && typeof docusign.ApiClient === 'function') {
    return docusign;
  }
  return mod;
}

type TokenCache = { accessToken: string; expiresAtMs: number };

const jwtCache = new Map<string, TokenCache>();
const JWT_LIFETIME_SEC = 1200;

function str(config: Record<string, unknown>, key: string): string {
  const v = config[key];
  return typeof v === 'string' ? v.trim() : '';
}

export function parseDocusignRsaPem(pem: string): Buffer {
  const raw = pem.replace(/\\n/g, '\n').trim();
  const match = raw.match(
    /-----BEGIN ([A-Z0-9 ]+)-----([A-Za-z0-9+/=\s]+)-----END \1-----/,
  );
  if (!match) {
    throw new EsignError(
      'DocuSign RSA private key is not a valid PEM',
      'VALIDATION',
    );
  }
  const label = match[1];
  const b64 = match[2].replace(/\s+/g, '');
  const wrapped = b64.match(/.{1,64}/g)?.join('\n') ?? b64;
  const normalized = `-----BEGIN ${label}-----\n${wrapped}\n-----END ${label}-----`;
  const derType = label.includes('RSA') ? 'pkcs1' : 'pkcs8';
  try {
    createPrivateKey({
      key: Buffer.from(b64, 'base64'),
      format: 'der',
      type: derType,
    });
  } catch {
    throw new EsignError(
      'DocuSign RSA private key is not a valid PEM',
      'VALIDATION',
    );
  }
  return Buffer.from(normalized);
}

function vendorErrorText(err: unknown): string {
  if (typeof err === 'string') return err;
  if (!err || typeof err !== 'object') return '';
  const rec = err as {
    message?: unknown;
    response?: { body?: unknown; data?: unknown; text?: unknown };
  };
  const payload = rec.response?.data ?? rec.response?.body;
  if (payload && typeof payload === 'object') {
    const b = payload as {
      error?: unknown;
      errorCode?: unknown;
      error_description?: unknown;
      message?: unknown;
    };
    const parts = [b.errorCode, b.error, b.error_description, b.message]
      .filter((v): v is string => typeof v === 'string' && v.trim().length > 0);
    if (parts.length) return parts.join(' ');
  }
  if (typeof rec.response?.text === 'string' && rec.response.text.trim()) {
    return rec.response.text;
  }
  if (typeof payload === 'string' && payload.trim()) return payload;
  return typeof rec.message === 'string' ? rec.message : '';
}

function mapDocusignAuthError(err: unknown, fallback: string): EsignError {
  const raw = vendorErrorText(err);
  const lower = raw.toLowerCase();
  if (lower.includes('consent')) {
    return new EsignError(
      'DocuSign JWT consent is required for this integration user',
      'VALIDATION',
    );
  }
  if (
    lower.includes('invalid_grant') ||
    lower.includes('issuer_not_found') ||
    lower.includes('unauthorized')
  ) {
    return new EsignError(
      'DocuSign rejected these credentials (integration key, user id, or private key)',
      'VALIDATION',
    );
  }
  return new EsignError(raw.trim() || fallback, 'VENDOR_API');
}

export class DocusignClient {
  constructor(
    private readonly connectorId: string,
    private readonly config: Record<string, unknown>,
  ) {}

  private get accountId(): string {
    const id = str(this.config, 'accountId');
    if (!id)
      throw new EsignError('DocuSign connector is missing accountId', 'VALIDATION');
    return id;
  }

  async envelopesApi() {
    const docusign = await getDocusign();
    const apiClient = await this.authenticatedClient();
    return new docusign.EnvelopesApi(apiClient);
  }

  /** JWT + GET /accounts/{accountId}. Skips the token cache. */
  async verifyAccount(): Promise<void> {
    const docusign = await getDocusign();
    const apiClient = await this.authenticatedClient({ skipCache: true });
    const accountsApi = new docusign.AccountsApi(apiClient);
    try {
      await accountsApi.getAccountInformation(this.accountId);
    } catch (err) {
      if (err instanceof EsignError) throw err;
      throw mapDocusignAuthError(
        err,
        'DocuSign account id is invalid or inaccessible',
      );
    }
  }

  private async authenticatedClient(opts?: { skipCache?: boolean }) {
    const docusign = await getDocusign();
    const cached = opts?.skipCache
      ? undefined
      : jwtCache.get(this.connectorId);
    const apiClient = new docusign.ApiClient();
    apiClient.setOAuthBasePath(
      str(this.config, 'oauthBasePath').replace(/^https?:\/\//, '') ||
        'account-d.docusign.com',
    );
    apiClient.setBasePath(
      str(this.config, 'basePath') || 'https://demo.docusign.net/restapi',
    );

    if (cached && cached.expiresAtMs > Date.now() + 60_000) {
      apiClient.addDefaultHeader('Authorization', `Bearer ${cached.accessToken}`);
      return apiClient;
    }

    const integrationKey = str(this.config, 'integrationKey');
    const userId = str(this.config, 'userId');
    const pem = str(this.config, 'rsaPrivateKey');
    if (!integrationKey || !userId || !pem) {
      throw new EsignError(
        'DocuSign connector is missing integrationKey, userId, or rsaPrivateKey',
        'VALIDATION',
      );
    }
    const keyBuf = parseDocusignRsaPem(pem);

    let results: { body: { access_token: string } };
    try {
      results = await apiClient.requestJWTUserToken(
        integrationKey,
        userId,
        ['signature', 'impersonation'],
        keyBuf,
        JWT_LIFETIME_SEC,
      );
    } catch (err) {
      throw mapDocusignAuthError(err, 'DocuSign JWT authentication failed');
    }
    const accessToken = results.body.access_token;
    if (!opts?.skipCache) {
      jwtCache.set(this.connectorId, {
        accessToken,
        expiresAtMs: Date.now() + JWT_LIFETIME_SEC * 1000,
      });
    }
    apiClient.addDefaultHeader('Authorization', `Bearer ${accessToken}`);
    return apiClient;
  }

  async createEnvelopeFromPdf(input: CreateEnvelopeInput): Promise<string> {
    if (!input.pdf.length) {
      throw new EsignError('DocuSign envelope is missing a PDF', 'VALIDATION');
    }
    const envelopesApi = await this.envelopesApi();
    // No tabs → DocuSign free-form signing (signer places signature on the PDF).
    // Optional SignHere tabs skip the UI and jump to /esign/done.
    const signers = input.signers.map((s, index) => ({
      email: s.email,
      name: s.name.trim() || s.email,
      recipientId: String(index + 1),
      routingOrder: String(s.routingOrder),
      clientUserId: s.clientUserId,
      roleName: s.role,
    }));

    let summary: { envelopeId?: string };
    try {
      summary = await envelopesApi.createEnvelope(this.accountId, {
        envelopeDefinition: {
          emailSubject: input.subject.slice(0, 95) || 'Please sign',
          documents: [
            {
              documentBase64: input.pdf.toString('base64'),
              documentId: '1',
              name: input.fileName || 'contract.pdf',
              fileExtension: 'pdf',
            },
          ],
          recipients: { signers },
          status: 'sent',
          ...this.eventNotification(input.webhookUrl),
        },
      });
    } catch (err) {
      throw mapDocusignAuthError(err, 'DocuSign create envelope failed');
    }
    if (!summary.envelopeId) {
      throw new EsignError('DocuSign did not return an envelope id', 'VENDOR_API');
    }
    return summary.envelopeId;
  }

  /**
   * Per-envelope Connect callback so a shared account only notifies the creating backend.
   * Skipped when an account-level Connect configuration is in use (unchanged behaviour)
   * or the URL is not https (DocuSign rejects it; local dev).
   */
  private eventNotification(webhookUrl?: string) {
    if (str(this.config, 'connectConfigurationId')) return {};
    if (!webhookUrl?.startsWith('https://')) return {};
    return {
      eventNotification: {
        url: webhookUrl,
        requireAcknowledgment: 'true',
        includeHMAC: 'true',
        loggingEnabled: 'true',
        deliveryMode: 'SIM',
        events: [
          'envelope-completed',
          'envelope-declined',
          'envelope-voided',
          'recipient-completed',
          'recipient-declined',
          'recipient-delivered',
        ],
        eventData: {
          version: 'restv2.1',
          format: 'json',
          includeData: ['recipients'],
        },
      },
    };
  }

  async createRecipientView(input: CreateSigningSessionInput): Promise<string> {
    const envelopesApi = await this.envelopesApi();
    const result = await envelopesApi.createRecipientView(
      this.accountId,
      input.envelopeId,
      {
        recipientViewRequest: {
          returnUrl: input.returnUrl,
          authenticationMethod: 'none',
          email: input.email,
          userName: input.name,
          clientUserId: input.clientUserId,
        },
      },
    );
    if (!result.url) {
      throw new EsignError(
        'DocuSign did not return a recipient view URL',
        'VENDOR_API',
      );
    }
    return result.url;
  }

  async downloadCombinedPdf(envelopeId: string): Promise<Buffer> {
    const envelopesApi = await this.envelopesApi();
    const listed = await envelopesApi.listDocuments(this.accountId, envelopeId);
    const docs = listed.envelopeDocuments ?? [];
    const documentId =
      docs.find((d) => d.documentId && d.documentId !== 'certificate')
        ?.documentId ?? '1';
    const bytes = await envelopesApi.getDocument(
      this.accountId,
      envelopeId,
      documentId,
      {},
    );
    if (Buffer.isBuffer(bytes)) return bytes;
    if (typeof bytes === 'string') return Buffer.from(bytes, 'base64');
    return Buffer.from(bytes);
  }

  async voidEnvelope(envelopeId: string, reason: string): Promise<void> {
    const envelopesApi = await this.envelopesApi();
    await envelopesApi.update(this.accountId, envelopeId, {
      envelope: { status: 'voided', voidedReason: reason.slice(0, 200) },
    });
  }
}
