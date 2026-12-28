import type { TFunction } from 'i18next';
import { formatEnum } from './format-field-value.js';

/** Slug for locale keys: "Staffing & Recruitment" → "staffing_recruitment". */
export function enumSlug(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/&/g, ' ')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
}

/**
 * Translate known RFP select values (priority / category / type).
 * Falls back to formatEnum English labels when no key exists.
 */
export function translateRfpEnum(
  t: TFunction,
  kind: 'priority' | 'category' | 'type' | 'department',
  value: string | null | undefined,
): string {
  if (value == null || value === '') return '—';
  const slug = enumSlug(value);
  return t(`rfp:enums.${kind}.${slug}`, {
    defaultValue: formatEnum(value),
  });
}

/** Translate an RFP lifecycle status code for inline text (not badges). */
export function translateRfpStatus(
  t: TFunction,
  status: string | null | undefined,
): string {
  if (status == null || status === '') return '—';
  const key = status.trim().toLowerCase().replace(/ /g, '_');
  return t(`rfp:status.${key}`, {
    defaultValue: formatEnum(status),
  });
}
