import type {
  EsignConnector,
  EsignProvider,
  ResolvedEsignConnector,
} from '../esign.connector.js';
import { EsignError } from '../esign.types.js';
import { DocusealAdapter } from './docuseal/docuseal.adapter.js';
import { DocusignAdapter } from './docusign/docusign.adapter.js';

export function createEsignAdapter(
  connector: ResolvedEsignConnector,
): EsignConnector {
  const provider = connector.provider;
  if (provider === 'docuseal') {
    return new DocusealAdapter(connector.config);
  }
  if (provider === 'docusign') {
    return new DocusignAdapter(connector.id, connector.config);
  }
  throw new EsignError(`Unsupported e-sign provider: ${provider}`, 'VALIDATION');
}

export function asEsignProvider(type: string): EsignProvider {
  if (type === 'docuseal' || type === 'docusign') return type;
  throw new EsignError(`Unsupported e-sign connector type: ${type}`, 'VALIDATION');
}
