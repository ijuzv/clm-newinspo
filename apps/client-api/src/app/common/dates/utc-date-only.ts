/**
 * UTC calendar-day helpers shared across RFP / proposals / scheduled jobs.
 * Keep behavior identical: date-only at midnight UTC from ISO date slice.
 */

export function toUtcDateOnly(d: Date): Date {
  return new Date(`${d.toISOString().slice(0, 10)}T00:00:00.000Z`);
}

export function parseUtcDateOnly(value: string): Date | null {
  const s = value.trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const d = new Date(`${s}T00:00:00.000Z`);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function dateOnlyIso(d: Date): string {
  return toUtcDateOnly(d).toISOString().slice(0, 10);
}
