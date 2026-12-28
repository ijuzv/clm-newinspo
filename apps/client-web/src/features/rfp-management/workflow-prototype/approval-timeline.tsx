import type { Recommendation } from './types.js';

export function recommendationLabel(r: Recommendation) {
  if (!r) return '—';
  return r.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}
