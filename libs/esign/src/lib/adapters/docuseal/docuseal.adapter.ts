import { verifyDocusealHmacSignature } from '../../esign.callback.js';
import type {
  CreateEnvelopeInput,
  CreateSigningSessionInput,
  EsignConnector,
  ParsedWebhook,
  VerifyWebhookInput,
} from '../../esign.connector.js';
import { roleFromSubmitterLabel } from '../../esign.roles.js';
import { EsignError, type SigningRole } from '../../esign.types.js';
import { DocusealClient } from './docuseal.client.js';

function str(config: Record<string, unknown>, key: string): string {
  const v = config[key];
  return typeof v === 'string' ? v.trim() : '';
}

export class DocusealAdapter implements EsignConnector {
  readonly provider = 'docuseal' as const;
  private readonly client: DocusealClient;
  private readonly webhookSecret: string;
  private readonly templateId: string;

  constructor(config: Record<string, unknown>) {
    const baseUrl = str(config, 'baseUrl') || 'https://api.docuseal.com';
    const apiKey = str(config, 'apiKey');
    if (!apiKey) {
      throw new EsignError('DocuSeal connector is missing apiKey', 'VALIDATION');
    }
    const templateId = str(config, 'templateId');
    if (!templateId) {
      throw new EsignError(
        'DocuSeal connector is missing templateId',
        'VALIDATION',
      );
    }
    this.client = new DocusealClient(
      baseUrl,
      apiKey,
      str(config, 'signingHost') || undefined,
    );
    this.webhookSecret = str(config, 'webhookSecret');
    this.templateId = templateId;
  }

  async createEnvelope(
    input: CreateEnvelopeInput,
  ): Promise<{ envelopeId: string }> {
    const submitters = input.signers.map((s) => ({
      role: s.role,
      email: s.email,
      name: s.name,
      external_id: s.role,
    }));

    let templateId = this.templateId;
    if (input.preferSigned) {
      if (!input.pdf.byteLength) {
        throw new EsignError(
          'Signed PDF is required before the next DocuSeal envelope can start',
          'VALIDATION',
        );
      }
      const cloned = await this.client.cloneTemplate({
        templateId: this.templateId,
        name: input.subject || undefined,
      });
      templateId = cloned.templateId;
      await this.client.replaceTemplateDocument({
        templateId,
        file: input.pdf.toString('base64'),
        name: input.fileName,
        position: 0,
      });
    }

    const created = await this.client.createTemplateSubmission({
      templateId,
      submitters,
    });
    return { envelopeId: created.envelopeId };
  }

  async createSigningSession(
    input: CreateSigningSessionInput,
  ): Promise<{ redirectUrl: string }> {
    const submission = await this.client.getSubmission(input.envelopeId);
    const url = this.client.signingUrlForRole(
      submission.submitters ?? [],
      input.role,
    );
    if (!url) {
      throw new EsignError(
        'DocuSeal did not return a signing URL for this signer',
        'VENDOR_API',
      );
    }
    return { redirectUrl: url };
  }

  async downloadSignedPdf(envelopeId: string): Promise<Buffer> {
    const docs = await this.client.downloadSubmissionDocuments(envelopeId);
    const url = docs[0]?.url;
    if (!url) {
      throw new EsignError(
        'DocuSeal did not return a signed document URL',
        'VENDOR_API',
      );
    }
    return this.client.fetchUrlBytes(url);
  }

  async voidEnvelope(envelopeId: string, _reason: string): Promise<void> {
    await this.client.archiveSubmission(envelopeId).catch(() => undefined);
  }

  verifyWebhook(input: VerifyWebhookInput): boolean {
    const signature = header(input.headers, 'x-docuseal-signature');
    const shared = header(input.headers, 'x-docuseal-webhook-secret');
    return verifyDocusealHmacSignature(
      input.raw,
      signature,
      this.webhookSecret,
      shared,
    );
  }

  parseWebhook(raw: Buffer): ParsedWebhook {
    const payload = JSON.parse(raw.toString('utf8')) as {
      event_type?: string;
      timestamp?: string;
      data?: Record<string, unknown>;
    };
    const eventType = payload.event_type ?? '';
    const data = payload.data ?? {};
    const envelopeId = extractDocusealSubmissionId(data);
    if (!envelopeId) {
      throw new EsignError('DocuSeal webhook missing submission id', 'VALIDATION');
    }
    return {
      envelopeId,
      eventId: buildDocusealEventId(eventType, data),
      kind: mapDocusealEvent(eventType),
      role: resolveDocusealRole(eventType, data),
    };
  }
}

function header(
  headers: Record<string, string | string[] | undefined>,
  name: string,
): string | undefined {
  const v = headers[name] ?? headers[name.toLowerCase()];
  return Array.isArray(v) ? v[0] : v;
}

function mapDocusealEvent(
  eventType: string,
): ParsedWebhook['kind'] {
  if (eventType === 'form.viewed' || eventType === 'form.started') return 'opened';
  if (eventType === 'form.completed') return 'completed';
  if (eventType === 'form.declined') return 'declined';
  if (eventType === 'submission.expired') return 'expired';
  if (eventType === 'submission.completed') return 'envelope-completed';
  return 'opened';
}

function extractDocusealSubmissionId(
  data: Record<string, unknown>,
): string | null {
  if (data.submission_id !== undefined && data.submission_id !== null) {
    return String(data.submission_id);
  }
  const nested = (data.submission as { id?: unknown } | undefined)?.id;
  if (nested !== undefined && nested !== null) return String(nested);
  if (
    data.id !== undefined &&
    data.id !== null &&
    Array.isArray((data as { submitters?: unknown }).submitters)
  ) {
    return String(data.id);
  }
  return null;
}

function buildDocusealEventId(
  eventType: string,
  data: Record<string, unknown>,
): string {
  const id =
    data.id ?? data.submission_id ?? data.submitter_id ?? data.timestamp ?? '';
  const submitterId = data.submitter_id ?? data.id ?? '';
  return `${eventType}:${String(id)}:${String(submitterId)}`;
}

function resolveDocusealRole(
  eventType: string,
  data: Record<string, unknown>,
): SigningRole | undefined {
  if (eventType.startsWith('submission.')) return undefined;
  const externalId =
    typeof data.external_id === 'string' ? data.external_id : undefined;
  if (externalId) {
    const r = roleFromSubmitterLabel(externalId);
    if (r) return r;
  }
  const roleLabel = typeof data.role === 'string' ? data.role : undefined;
  return roleFromSubmitterLabel(roleLabel) ?? undefined;
}
