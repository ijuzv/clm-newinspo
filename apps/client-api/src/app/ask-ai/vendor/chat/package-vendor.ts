/** Prose for vendor Ask AI. A count or an industry breakdown is the only picture. */

import type { AskAiVisual } from '../../visual.js';

export type VendorListLine = {
  organisationName?: string | null;
  organisationCode?: string | null;
  contactPersonName?: string | null;
  email?: string | null;
  industry?: string | null;
  organisationType?: string | null;
  countryName?: string | null;
};

export type VendorDetailLine = VendorListLine & {
  contactPersonName?: string | null;
  email?: string | null;
  phone?: string | null;
  websiteUrl?: string | null;
  linkedinUrl?: string | null;
  addressLine1?: string | null;
  zipCode?: string | null;
  description?: string | null;
  status?: string | null;
};

function text(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

function listLine(item: VendorListLine, index: number): string {
  const name = text(item.organisationName) ?? 'Unnamed vendor';
  const code = text(item.organisationCode);
  const title = code ? `${name} (${code})` : name;
  const person = text(item.contactPersonName);
  const email = text(item.email);
  const contact = person && email ? `${person} (${email})` : person || email;
  return contact ? `${index + 1}. ${title} - Contact Person: ${contact}` : `${index + 1}. ${title}`;
}

export function formatVendorListProse(total: number, items: VendorListLine[]): string {
  const noun = total === 1 ? 'vendor' : 'vendors';
  if (!items.length) return `Total ${total} ${noun}. No matching vendors.`;
  const more = total > items.length ? `\nShowing ${items.length} of ${total}.` : '';
  return `Total ${total} ${noun}.\n${items.map(listLine).join('\n')}${more}`;
}

function bullet(label: string, value: string | null | undefined): string | null {
  const line = text(value);
  if (!line || line === '0') return null;
  return `• ${label}: ${line}`;
}

export function formatVendorDetailProse(item: VendorDetailLine | undefined): string {
  if (!item) return 'No matching vendor.';
  const name = text(item.organisationName) ?? 'Unnamed vendor';
  const code = text(item.organisationCode);
  const title = code ? `${name} (${code})` : name;
  const lines = [
    bullet('Industry', item.industry),
    bullet('Type', item.organisationType),
    bullet('Contact', item.contactPersonName),
    bullet('Email', item.email),
    bullet('Phone', item.phone),
    bullet('Website', item.websiteUrl),
    bullet('LinkedIn', item.linkedinUrl),
    bullet('Address', item.addressLine1),
    bullet('Postal code', item.zipCode),
    bullet('Country', item.countryName),
    bullet('Description', item.description),
  ].filter((line): line is string => Boolean(line));
  return lines.length ? `${title}\n\nVendor details\n${lines.join('\n')}` : title;
}

function bucketName(bucket: Record<string, unknown>): string {
  const name = bucket.name ?? bucket.industry ?? bucket.type ?? bucket.zipCode;
  if (name == null || String(name).trim() === '') return 'Unspecified';
  return String(name);
}

export function formatVendorStatisticsProse(stats: {
  total: number;
  groupBy?: string;
  buckets?: Array<Record<string, unknown>>;
  status?: string;
}): string {
  const noun = stats.status === 'inactive' ? 'inactive vendors' : stats.status === 'active' ? 'active vendors' : 'vendors';
  if (!stats.total) return `There are no ${noun}.`;
  const head = `There are ${stats.total} ${noun}.`;
  const buckets = stats.buckets ?? [];
  if (!buckets.length) return head;
  const lines = buckets.map((bucket) => `${bucketName(bucket)}: ${Number(bucket.count) || 0}`);
  return `${head}\n${lines.join('\n')}`;
}

type CompletenessField = { missing?: number; present?: number; complete?: number };

export function formatVendorCompletenessProse(result: {
  total?: number;
  field?: string;
  state?: string;
  items?: Array<{ organisationName?: string | null; organisationCode?: string | null }>;
  website?: CompletenessField;
  linkedin?: CompletenessField;
  logo?: CompletenessField;
  geo?: CompletenessField;
  industry?: CompletenessField;
  organisationType?: CompletenessField;
}): string {
  if (result.field) {
    const total = result.total ?? result.items?.length ?? 0;
    const state = result.state === 'present' ? 'have' : 'are missing';
    const head = `${total} vendors ${state} ${result.field}.`;
    const lines = (result.items ?? []).map((item, index) => listLine(item, index));
    return lines.length ? `${head}\n${lines.join('\n')}` : head;
  }
  const total = result.total ?? 0;
  const fields: Array<[string, CompletenessField | undefined]> = [
    ['Website', result.website],
    ['LinkedIn', result.linkedin],
    ['Logo', result.logo],
    ['Location', result.geo],
    ['Industry', result.industry],
    ['Type', result.organisationType],
  ];
  const lines = fields
    .filter((entry): entry is [string, CompletenessField] => Boolean(entry[1]?.missing))
    .map(([label, field]) => `• ${label}: ${field.missing} missing of ${total}`);
  return [`${total} active vendors.`, ...lines].join('\n');
}

export function vendorListVisual(_total: number, _items: VendorListLine[]): AskAiVisual | null {
  return null;
}

export function vendorDetailVisual(_item: VendorDetailLine | undefined): AskAiVisual | null {
  return null;
}

export function vendorStatisticsVisual(stats: {
  total: number;
  buckets?: Array<Record<string, unknown>>;
  noun: string;
}): AskAiVisual | null {
  const buckets = stats.buckets ?? [];
  if (buckets.length) {
    return {
      kind: 'rank',
      rows: buckets.map((bucket) => ({
        label: bucketName(bucket),
        value: Number(bucket.count) || 0,
      })),
    };
  }
  if (stats.total <= 0) return null;
  return { kind: 'stats', rows: [{ label: 'Total', value: stats.total, note: stats.noun }] };
}
