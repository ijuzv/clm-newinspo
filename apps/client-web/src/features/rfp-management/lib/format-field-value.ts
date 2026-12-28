import {
  formatAppDate,
  formatAppDateTime,
} from '../../../lib/datetime/format-app-date.js';
import { createDefaultRfpFields } from '../../form-builder/lib/default-rfp-fields.js';

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function formatDate(iso: string): string {
  const hasTime = iso.includes('T') && !iso.endsWith('T00:00:00.000Z');
  return hasTime ? formatAppDateTime(iso) : formatAppDate(iso);
}

function formatObject(value: Record<string, unknown>): string {
  const named =
    value.name ??
    value.label ??
    value.title ??
    value.code ??
    value.organisationName ??
    value.originalFileName;
  if (typeof named === 'string' && named.trim()) return named;
  if (typeof value.amount === 'string' || typeof value.amount === 'number') {
    const currency = typeof value.currency === 'string' ? value.currency : '';
    return `${currency} ${value.amount}`.trim();
  }
  if (value.from || value.to) {
    return [value.from, value.to]
      .map((part) => (typeof part === 'string' ? formatDate(part) : ''))
      .filter(Boolean)
      .join(' – ');
  }
  if (typeof value.number === 'string' && value.number.trim()) {
    const dial = typeof value.dialCode === 'string' ? value.dialCode : '';
    return `${dial} ${value.number}`.trim();
  }
  if (Array.isArray(value.rows)) {
    return value.rows
      .map((row) => formatFieldValue(row))
      .filter((part) => part && part !== '—')
      .join('; ');
  }
  return Object.values(value)
    .map((part) => formatFieldValue(part))
    .filter((part) => part && part !== '—')
    .join(', ');
}

let optionLabelByValue: Map<string, string> | null = null;

function addOptionKeys(
  map: Map<string, string>,
  value: string,
  label: string,
): void {
  const lower = value.trim().toLowerCase();
  if (!lower) return;
  map.set(lower, label);
  map.set(lower.replace(/ /g, '_'), label);
  map.set(lower.replace(/ & /g, '___').replace(/ /g, '_'), label);
  map.set(lower.replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, ''), label);
}

function rfpOptionLabels(): Map<string, string> {
  if (optionLabelByValue) return optionLabelByValue;
  const map = new Map<string, string>();
  for (const field of createDefaultRfpFields()) {
    for (const item of field.optionItems ?? []) {
      addOptionKeys(map, item.value, item.label);
    }
  }
  optionLabelByValue = map;
  return map;
}

function titleCase(value: string): string {
  return value.replace(/\b\w/g, (char) => char.toUpperCase());
}

function isEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

export function formatEnum(value: string | null | undefined): string {
  if (value == null || value === '') return '—';
  const raw = String(value).trim();
  const lower = raw.toLowerCase();
  const spaced = lower.replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim();
  const labels = rfpOptionLabels();
  return (
    labels.get(lower) ??
    labels.get(spaced) ??
    labels.get(lower.replace(/ /g, '_')) ??
    titleCase(spaced)
  );
}

export function formatFieldValue(value: unknown): string {
  if (value == null || value === '') return '—';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'number') return String(value);
  if (typeof value === 'string') {
    const stripped = value.replace(/<[^>]*>/g, '').trim();
    if (!stripped) return '—';
    if (isEmail(stripped)) return stripped;
    if (/^\d{4}-\d{2}-\d{2}/.test(stripped)) return formatDate(stripped);
    return formatEnum(stripped);
  }
  if (Array.isArray(value)) {
    const parts = value
      .map((item) => formatFieldValue(item))
      .filter((part) => part && part !== '—');
    return parts.length ? parts.join(', ') : '—';
  }
  if (isRecord(value)) return formatObject(value) || '—';
  return String(value);
}
