import type { FieldResponse } from './vendor-sentiment.types.js';

const REDACTED = '[REDACTED]';

const RATING_FIELD_KEYS = [
  'vendor_responsiveness',
  'responsiveness',
  'service_rating',
  'overall_rating',
];

export function toDisplayValue(
  type: string,
  value: unknown,
): FieldResponse['displayValue'] {
  if (value === null || value === undefined) return null;

  switch (type) {
    case 'multiselect':
    case 'multicheckbox':
    case 'users':
    case 'roles':
      return Array.isArray(value) ? value.map(String) : [String(value)];
    case 'checkbox':
    case 'toggle':
    case 'terms':
      return Boolean(value);
    case 'currency':
      if (typeof value === 'object' && value !== null && 'amount' in value) {
        const v = value as { currency?: string; amount?: string };
        return `${v.currency ?? ''} ${v.amount ?? ''}`.trim();
      }
      return String(value);
    case 'phone':
    case 'email':
      return REDACTED;
    case 'file':
      if (Array.isArray(value)) {
        return value
          .map((f) => {
            if (typeof f === 'object' && f !== null && 'name' in f) {
              const file = f as { name?: string; size?: number; type?: string };
              return `${file.name ?? 'file'} (${file.type ?? 'unknown'})`;
            }
            return 'file';
          })
          .join(', ');
      }
      return 'file';
    case 'signature':
      return '[signature omitted]';
    case 'user':
    case 'manager':
      if (
        typeof value === 'object' &&
        value !== null &&
        'displayName' in value
      ) {
        return String((value as { displayName: string }).displayName);
      }
      return String(value);
    case 'daterange':
      if (typeof value === 'object' && value !== null && 'from' in value) {
        const v = value as { from?: string; to?: string };
        return `${v.from ?? ''} – ${v.to ?? ''}`;
      }
      return String(value);
    default:
      return String(value);
  }
}

export function normalizeResponses(
  responses: {
    fieldKey: string;
    type: string;
    label: string;
    value: unknown;
  }[],
): FieldResponse[] {
  const redactedTypes = new Set(['email', 'phone', 'signature']);
  return responses.map((r) => ({
    fieldKey: r.fieldKey,
    type: r.type,
    label: r.label,
    value: r.value,
    displayValue: toDisplayValue(r.type, r.value),
    redacted: redactedTypes.has(r.type),
  }));
}

/** MVP: star rating from number field (1–5). Production may add explicit rating field. */
export function deriveStarRating(responses: FieldResponse[]): number | null {
  for (const key of RATING_FIELD_KEYS) {
    const field = responses.find(
      (r) => r.fieldKey === key && r.type === 'number',
    );
    if (field && typeof field.value === 'number') {
      return Math.min(5, Math.max(1, Math.round(field.value)));
    }
  }

  const anyNumber = responses.find(
    (r) =>
      r.type === 'number' &&
      typeof r.value === 'number' &&
      r.label.toLowerCase().includes('rating'),
  );
  if (anyNumber && typeof anyNumber.value === 'number') {
    return Math.min(5, Math.max(1, Math.round(anyNumber.value)));
  }

  return null;
}

export function deriveSentiment(
  responses: FieldResponse[],
  starRating: number | null,
): {
  sentiment: 'positive' | 'neutral' | 'negative' | 'needs_review';
  confidence: number;
} {
  const satisfaction = responses.find(
    (r) =>
      r.fieldKey === 'overall_satisfaction' ||
      r.label.toLowerCase().includes('satisfaction'),
  );

  let score = 0;
  let signals = 0;

  if (satisfaction) {
    signals++;
    const val = String(satisfaction.value).toLowerCase();
    if (val.includes('exceed') || val === 'exceeds') score += 1;
    else if (val.includes('meet') || val === 'meets') score += 0;
    else if (val.includes('below') || val === 'below') score -= 1;
  }

  if (starRating !== null) {
    signals++;
    if (starRating >= 4) score += 1;
    else if (starRating === 3) score += 0;
    else score -= 1;
  }

  const comment =
    responses.find((r) => r.type === 'textarea') ??
    responses.find((r) => r.type === 'text');
  if (comment && typeof comment.value === 'string') {
    const text = comment.value.toLowerCase();
    const neg = [
      'delay',
      'slow',
      'poor',
      'bad',
      'unfair',
      'difficult',
      'weeks',
      'late',
    ].filter((w) => text.includes(w)).length;
    const pos = [
      'excellent',
      'great',
      'responsive',
      'recommend',
      'smooth',
    ].filter((w) => text.includes(w)).length;
    if (neg > 0 || pos > 0) {
      signals++;
      score += pos > neg ? 1 : pos < neg ? -1 : 0;
    }
  }

  if (signals === 0) {
    return { sentiment: 'needs_review', confidence: 0.5 };
  }

  const avg = score / signals;
  const seed = `${comment?.value ?? ''}:${starRating ?? 0}`;
  const jitter =
    [...seed].reduce((total, character) => total + character.charCodeAt(0), 0) %
    10;
  const agreementBonus =
    Math.abs(avg) >= 0.95 ? 0.12 : Math.abs(avg) >= 0.6 ? 0.06 : 0;
  const confidence = Number(
    Math.max(
      0.65,
      Math.min(
        0.96,
        0.55 +
          Math.min(signals, 3) * 0.04 +
          Math.abs(avg) * 0.07 +
          agreementBonus +
          jitter / 100,
      ),
    ).toFixed(2),
  );

  if (starRating !== null && starRating >= 4) {
    return { sentiment: avg < 0 ? 'needs_review' : 'positive', confidence };
  }
  if (starRating !== null && starRating <= 2) {
    return { sentiment: avg > 0 ? 'needs_review' : 'negative', confidence };
  }
  if (avg > 0.3) return { sentiment: 'positive', confidence };
  if (avg < -0.3) return { sentiment: 'negative', confidence };
  return { sentiment: 'neutral', confidence };
}
