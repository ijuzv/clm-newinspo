import { EsignError } from '../../esign.types.js';
import {
  roleFromSubmitterLabel,
  roleLabelForSigningRole,
} from '../../esign.roles.js';
import type { SigningRole } from '../../esign.types.js';

export interface DocusealApiSubmitter {
  id: number;
  email: string;
  role: string;
  slug: string;
  embed_src?: string;
  status?: string;
  submission_id?: number;
  external_id?: string;
}

export interface DocusealApiSubmission {
  id: number;
  status?: string;
  audit_log_url?: string;
  submitters: DocusealApiSubmitter[];
  documents?: Array<{ url?: string; name?: string }>;
}

export class DocusealClient {
  constructor(
    private readonly baseUrl: string,
    private readonly apiKey: string,
    private readonly signingHost?: string,
  ) {}

  async cloneTemplate(input: {
    templateId: string;
    name?: string;
  }): Promise<{ templateId: string }> {
    const res = await this.request<{ id?: number }>(
      'POST',
      `/templates/${encodeURIComponent(input.templateId)}/clone`,
      input.name ? { name: input.name } : {},
    );
    if (!res.id) {
      throw new EsignError(
        'DocuSeal did not return a cloned template id',
        'VENDOR_API',
      );
    }
    return { templateId: String(res.id) };
  }

  async replaceTemplateDocument(input: {
    templateId: string;
    file: string;
    name?: string;
    position?: number;
  }): Promise<void> {
    await this.request(
      'PUT',
      `/templates/${encodeURIComponent(input.templateId)}/documents`,
      {
        documents: [
          {
            position: input.position ?? 0,
            file: input.file,
            name: input.name,
            replace: true,
          },
        ],
      },
    );
  }

  async getTemplate(templateId: string): Promise<{
    id?: number;
    submitters?: Array<{ name?: string; role?: string }>;
    roles?: Array<{ name?: string }>;
  }> {
    return this.request(
      'GET',
      `/templates/${encodeURIComponent(templateId)}`,
    );
  }

  async createTemplateSubmission(input: {
    templateId: string;
    submitters: Array<{
      role: SigningRole;
      email: string;
      name: string;
      external_id: string;
    }>;
  }): Promise<{ envelopeId: string; submitters: DocusealApiSubmitter[] }> {
    const res = await this.request<DocusealApiSubmitter[] | DocusealApiSubmission>(
      'POST',
      '/submissions',
      {
        template_id: Number(input.templateId) || input.templateId,
        send_email: false,
        order: 'preserved',
        submitters: this.submitterPayload(input.submitters),
      },
    );
    return this.envelopeFromResponse(res);
  }

  // ponytail: unused until DocuSeal Pro; adapter.createEnvelope should call this then.
  async createPdfSubmission(input: {
    fileName: string;
    pdfBase64: string;
    submitters: Array<{
      role: SigningRole;
      email: string;
      name: string;
      external_id: string;
    }>;
  }): Promise<{ envelopeId: string; submitters: DocusealApiSubmitter[] }> {
    const res = await this.request<DocusealApiSubmitter[] | DocusealApiSubmission>(
      'POST',
      '/submissions/pdf',
      {
        name: input.fileName.replace(/\.pdf$/i, '') || 'Contract',
        send_email: false,
        order: 'preserved',
        documents: [
          {
            name: input.fileName || 'contract.pdf',
            file: input.pdfBase64,
            fields: [{ name: 'signature', type: 'signature', required: true }],
          },
        ],
        submitters: this.submitterPayload(input.submitters),
      },
    );
    return this.envelopeFromResponse(res);
  }

  async getSubmission(submissionId: string): Promise<DocusealApiSubmission> {
    return this.request<DocusealApiSubmission>(
      'GET',
      `/submissions/${encodeURIComponent(submissionId)}`,
    );
  }

  async archiveSubmission(submissionId: string): Promise<void> {
    await this.request(
      'DELETE',
      `/submissions/${encodeURIComponent(submissionId)}`,
    );
  }

  async downloadSubmissionDocuments(
    submissionId: string,
  ): Promise<Array<{ name: string; url: string }>> {
    const res = await this.request<
      | Array<{ name: string; url: string }>
      | { documents?: Array<{ name: string; url: string }> }
    >('GET', `/submissions/${encodeURIComponent(submissionId)}/documents`);
    if (Array.isArray(res)) return res;
    return res.documents ?? [];
  }

  async fetchUrlBytes(url: string): Promise<Buffer> {
    const res = await fetch(url);
    if (!res.ok) {
      throw new EsignError(
        `Failed to download document (${res.status})`,
        'VENDOR_API',
      );
    }
    return Buffer.from(await res.arrayBuffer());
  }

  signingUrlForSubmitter(submitter: DocusealApiSubmitter): string | null {
    const host = (
      this.signingHost ||
      this.baseUrl
        .replace(/\/api\/?$/, '')
        .replace(/:\/\/api\./, '://')
    ).replace(/\/$/, '');
    if (submitter.embed_src) {
      if (/^https?:\/\//i.test(submitter.embed_src)) return submitter.embed_src;
      return `${host}${submitter.embed_src.startsWith('/') ? '' : '/'}${submitter.embed_src}`;
    }
    if (submitter.slug) {
      return `${host}/s/${submitter.slug}`;
    }
    return null;
  }

  signingUrlForRole(
    submitters: DocusealApiSubmitter[],
    role: SigningRole,
  ): string | null {
    const submitter = submitters.find(
      (s) =>
        roleFromSubmitterLabel(s.role) === role ||
        roleFromSubmitterLabel(s.external_id) === role ||
        s.external_id === role,
    );
    return submitter ? this.signingUrlForSubmitter(submitter) : null;
  }

  private submitterPayload(
    submitters: Array<{
      role: SigningRole;
      email: string;
      name: string;
      external_id: string;
    }>,
  ) {
    return submitters.map((s) => ({
      role: roleLabelForSigningRole(s.role),
      email: s.email,
      name: s.name,
      external_id: s.external_id,
      send_email: false,
    }));
  }

  private envelopeFromResponse(
    res: DocusealApiSubmitter[] | DocusealApiSubmission,
  ): { envelopeId: string; submitters: DocusealApiSubmitter[] } {
    const list = Array.isArray(res) ? res : res.submitters ?? [];
    const submissionId =
      list[0]?.submission_id ?? (Array.isArray(res) ? undefined : res.id);
    if (!submissionId) {
      throw new EsignError(
        'DocuSeal did not return a submission id',
        'VENDOR_API',
      );
    }
    return { envelopeId: String(submissionId), submitters: list };
  }

  private async request<T>(
    method: string,
    path: string,
    body?: unknown,
  ): Promise<T> {
    const url = `${this.baseUrl.replace(/\/$/, '')}${path.startsWith('/') ? path : `/${path}`}`;
    const res = await fetch(url, {
      method,
      headers: {
        'X-Auth-Token': this.apiKey,
        'Content-Type': 'application/json',
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    if (!res.ok) {
      throw new EsignError(
        `DocuSeal API ${method} ${path} failed (${res.status}): ${text.slice(0, 500)}`,
        'VENDOR_API',
      );
    }
    if (!text) return {} as T;
    return JSON.parse(text) as T;
  }
}
