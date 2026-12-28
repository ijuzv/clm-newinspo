import type {
  ConnectorCategory,
  ConnectorType,
} from '../../../features/connectors/api/types.js';

/** Muted accent tints for icons (minimal palette). */
export const TYPE_ACCENT: Record<ConnectorType, string> = {
  email: 'text-brand-ink/70',
  teams: 'text-sky-700/80',
  slack: 'text-violet-700/75',
  google_chat: 'text-blue-700/75',
  sms: 'text-teal-700/75',
  webhook: 'text-indigo-700/75',
  push: 'text-amber-700/75',
  sap: 'text-sky-800/80',
  oracle_fusion: 'text-rose-800/75',
  intra: 'text-purple-700/75',
  docuseal: 'text-teal-800/80',
  docusign: 'text-yellow-800/80',
};

export type MarketplaceOfferMeta = {
  connectorType: ConnectorType;
  category: ConnectorCategory;
  publisherKey: string;
  accentClass: string;
  featureCount: number;
};

export const MARKETPLACE_OFFERS: MarketplaceOfferMeta[] = [
  {
    connectorType: 'email',
    category: 'notification',
    publisherKey: 'offers.email.publisher',
    accentClass: TYPE_ACCENT.email,
    featureCount: 3,
  },
  {
    connectorType: 'teams',
    category: 'notification',
    publisherKey: 'offers.teams.publisher',
    accentClass: TYPE_ACCENT.teams,
    featureCount: 3,
  },
  {
    connectorType: 'slack',
    category: 'notification',
    publisherKey: 'offers.slack.publisher',
    accentClass: TYPE_ACCENT.slack,
    featureCount: 3,
  },
  {
    connectorType: 'google_chat',
    category: 'notification',
    publisherKey: 'offers.google_chat.publisher',
    accentClass: TYPE_ACCENT.google_chat,
    featureCount: 3,
  },
  {
    connectorType: 'sms',
    category: 'notification',
    publisherKey: 'offers.sms.publisher',
    accentClass: TYPE_ACCENT.sms,
    featureCount: 3,
  },
  {
    connectorType: 'webhook',
    category: 'notification',
    publisherKey: 'offers.webhook.publisher',
    accentClass: TYPE_ACCENT.webhook,
    featureCount: 3,
  },
  {
    connectorType: 'push',
    category: 'notification',
    publisherKey: 'offers.push.publisher',
    accentClass: TYPE_ACCENT.push,
    featureCount: 3,
  },
  {
    connectorType: 'sap',
    category: 'sap',
    publisherKey: 'offers.sap.publisher',
    accentClass: TYPE_ACCENT.sap,
    featureCount: 3,
  },
  {
    connectorType: 'oracle_fusion',
    category: 'oracle_fusion',
    publisherKey: 'offers.oracle_fusion.publisher',
    accentClass: TYPE_ACCENT.oracle_fusion,
    featureCount: 3,
  },
  {
    connectorType: 'intra',
    category: 'intra',
    publisherKey: 'offers.intra.publisher',
    accentClass: TYPE_ACCENT.intra,
    featureCount: 3,
  },
  {
    connectorType: 'docuseal',
    category: 'esign',
    publisherKey: 'offers.docuseal.publisher',
    accentClass: TYPE_ACCENT.docuseal,
    featureCount: 3,
  },
  {
    connectorType: 'docusign',
    category: 'esign',
    publisherKey: 'offers.docusign.publisher',
    accentClass: TYPE_ACCENT.docusign,
    featureCount: 3,
  },
];

export function offerMetaForType(type: ConnectorType): MarketplaceOfferMeta {
  const meta = MARKETPLACE_OFFERS.find((o) => o.connectorType === type);
  if (!meta) {
    return {
      connectorType: type,
      category: 'notification',
      publisherKey: 'offers.generic.publisher',
      accentClass: 'text-brand-muted',
      featureCount: 0,
    };
  }
  return meta;
}

export function configuredCountByType(
  connectors: Array<{ connectorType: ConnectorType; isActive: boolean }>,
): Map<ConnectorType, number> {
  const map = new Map<ConnectorType, number>();
  for (const c of connectors) {
    if (!c.isActive) continue;
    map.set(c.connectorType, (map.get(c.connectorType) ?? 0) + 1);
  }
  return map;
}
