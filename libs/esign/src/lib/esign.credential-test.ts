import { DocusealClient } from './adapters/docuseal/docuseal.client.js';
import { DocusignClient } from './adapters/docusign/docusign.client.js';
import type { EsignProvider } from './esign.connector.js';
import { roleFromSubmitterLabel } from './esign.roles.js';
import { EsignError } from './esign.types.js';

function str(config: Record<string, unknown>, key: string): string {
  const v = config[key];
  return typeof v === 'string' ? v.trim() : '';
}

export function templateHasApproverRole(tpl: {
  submitters?: Array<{ name?: string; role?: string }>;
  roles?: Array<{ name?: string }>;
}): boolean {
  const labels = [
    ...(tpl.submitters ?? []).flatMap((s) => [s.name, s.role]),
    ...(tpl.roles ?? []).map((r) => r.name),
  ];
  return labels.some((label) => roleFromSubmitterLabel(label) === 'approver');
}

/** Live vendor ping. Throws EsignError on failure. */
export async function testEsignCredentials(
  provider: EsignProvider,
  config: Record<string, unknown>,
): Promise<void> {
  if (provider === 'docuseal') {
    const apiKey = str(config, 'apiKey');
    const templateId = str(config, 'templateId');
    const baseUrl = str(config, 'baseUrl') || 'https://api.docuseal.com';
    if (!apiKey || !templateId) {
      throw new EsignError(
        'DocuSeal apiKey and templateId are required',
        'VALIDATION',
      );
    }
    const client = new DocusealClient(baseUrl, apiKey);
    const tpl = await client.getTemplate(templateId);
    if (!tpl.id) {
      throw new EsignError('DocuSeal template was not found', 'VALIDATION');
    }
    if (!templateHasApproverRole(tpl)) {
      throw new EsignError(
        'DocuSeal template must include an Approver role',
        'VALIDATION',
      );
    }
    return;
  }

  const missing = (
    [
      ['integrationKey', str(config, 'integrationKey')],
      ['userId', str(config, 'userId')],
      ['accountId', str(config, 'accountId')],
      ['rsaPrivateKey', str(config, 'rsaPrivateKey')],
    ] as const
  )
    .filter(([, v]) => !v)
    .map(([k]) => k);
  if (missing.length) {
    throw new EsignError(
      `DocuSign ${missing.join(', ')} ${missing.length === 1 ? 'is' : 'are'} required`,
      'VALIDATION',
    );
  }
  const client = new DocusignClient(
    `credential-test-${Date.now()}`,
    config,
  );
  await client.verifyAccount();
}
