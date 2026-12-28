/** Predefined feedback form choices (mock UI — matches seed / AI Insights examples). */

export const FEEDBACK_RESPONSIVENESS_VALUES = [
  '1',
  '2',
  '3',
  '4',
  '5',
] as const;

export type FeedbackResponsivenessValue =
  (typeof FEEDBACK_RESPONSIVENESS_VALUES)[number];

export const FEEDBACK_AREA_VALUES = [
  'delays',
  'support',
  'pricing',
  'quality',
  'reporting',
  'integration',
  'security',
  'contract_terms',
] as const;

export type FeedbackAreaValue = (typeof FEEDBACK_AREA_VALUES)[number];

export function feedbackAreasToString(selected: string[]): string {
  return selected.join(', ');
}

export function parseFeedbackAreas(value: string): string[] {
  const parts = value
    .split(/[,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const allowed = new Set<string>(FEEDBACK_AREA_VALUES);
  return parts.filter((p) => allowed.has(p));
}

export function responsivenessToNumber(value: string): number {
  const n = Number.parseInt(value, 10);
  return Number.isFinite(n) && n >= 1 && n <= 5 ? n : 3;
}

export function numberToResponsivenessValue(
  n: number,
): FeedbackResponsivenessValue {
  const clamped = Math.min(5, Math.max(1, Math.round(n)));
  return String(clamped) as FeedbackResponsivenessValue;
}
