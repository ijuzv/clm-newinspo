import type { ComponentType, SVGProps } from 'react';
import {
  ArrowsRightLeftIcon,
  BellAlertIcon,
  BuildingLibraryIcon,
  ChatBubbleLeftRightIcon,
  CircleStackIcon,
  DevicePhoneMobileIcon,
  EnvelopeIcon,
  GlobeAltIcon,
  PencilSquareIcon,
  PuzzlePieceIcon,
  UserGroupIcon,
} from '@heroicons/react/24/outline';

/** Stable category order for catalog chips and tenant filters. */
export const CATEGORY_ORDER = [
  'notification',
  'sap',
  'oracle_fusion',
  'intra',
  'esign',
] as const;

const PUBLISHER_BY_CODE: Record<string, string> = {
  email: 'CLM Platform',
  teams: 'Microsoft',
  slack: 'Slack',
  google_chat: 'Google',
  sms: 'Twilio',
  webhook: 'CLM Platform',
  push: 'Google Firebase',
  sap: 'SAP',
  oracle_fusion: 'Oracle',
  intra: 'Intra',
  docuseal: 'DocuSeal',
  docusign: 'DocuSign',
};

const ICON_BY_CODE: Record<
  string,
  ComponentType<SVGProps<SVGSVGElement>>
> = {
  email: EnvelopeIcon,
  teams: UserGroupIcon,
  slack: ChatBubbleLeftRightIcon,
  google_chat: ChatBubbleLeftRightIcon,
  sms: DevicePhoneMobileIcon,
  webhook: GlobeAltIcon,
  push: BellAlertIcon,
  sap: BuildingLibraryIcon,
  oracle_fusion: CircleStackIcon,
  intra: ArrowsRightLeftIcon,
  docuseal: PencilSquareIcon,
  docusign: PencilSquareIcon,
};

export function publisherForCode(code: string): string {
  return PUBLISHER_BY_CODE[code] ?? 'CLM Platform';
}

export function iconForCode(
  code: string,
): ComponentType<SVGProps<SVGSVGElement>> {
  return ICON_BY_CODE[code] ?? PuzzlePieceIcon;
}

export function formatCategoryLabel(category: string): string {
  return category
    .split('_')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export type CatalogTypeLike = {
  code: string;
  category: string;
  label: string;
  description: string | null;
};

export function matchesCatalogQuery(
  type: CatalogTypeLike,
  query: string,
): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const publisher = publisherForCode(type.code);
  const categoryLabel = formatCategoryLabel(type.category);
  const haystack = [
    type.label,
    type.code,
    type.description ?? '',
    type.category,
    categoryLabel,
    publisher,
  ]
    .join(' ')
    .toLowerCase();
  return haystack.includes(q);
}

/** Sort categories by CATEGORY_ORDER, then leftovers alphabetically. */
export function sortCategories(categories: string[]): string[] {
  const rank = new Map(CATEGORY_ORDER.map((c, i) => [c, i]));
  return [...categories].sort((a, b) => {
    const ra = rank.get(a as (typeof CATEGORY_ORDER)[number]);
    const rb = rank.get(b as (typeof CATEGORY_ORDER)[number]);
    if (ra != null && rb != null) return ra - rb;
    if (ra != null) return -1;
    if (rb != null) return 1;
    return a.localeCompare(b);
  });
}
