/** Mirrors apps/client-api/src/app/ask-ai/visual.ts. The client only draws this. */

export type AskAiVisualKind = 'stats' | 'rank' | 'status' | 'timeline' | 'workflow' | 'bar' | 'facts';

export type AskAiVisualTone = 'done' | 'current' | 'upcoming' | 'overdue';

export type AskAiVisualRow = {
  label: string;
  value?: number | null;
  max?: number | null;
  note?: string | null;
  tone?: AskAiVisualTone | null;
};

export type AskAiVisual = {
  kind: AskAiVisualKind;
  caption?: string;
  rows: AskAiVisualRow[];
  extra?: AskAiVisual | null;
};

const KINDS = new Set<string>(['stats', 'rank', 'status', 'timeline', 'workflow', 'bar', 'facts']);
const TONES = new Set<string>(['done', 'current', 'upcoming', 'overdue']);

export function readAskAiVisual(raw: unknown, nested = false): AskAiVisual | null {
  if (!raw || typeof raw !== 'object') return null;
  const v = raw as Record<string, unknown>;
  if (typeof v.kind !== 'string' || !KINDS.has(v.kind) || !Array.isArray(v.rows)) return null;
  const rows: AskAiVisualRow[] = [];
  for (const row of v.rows) {
    if (!row || typeof row !== 'object') continue;
    const r = row as Record<string, unknown>;
    if (typeof r.label !== 'string' || !r.label.trim()) continue;
    rows.push({
      label: r.label.trim(),
      value: typeof r.value === 'number' && Number.isFinite(r.value) ? r.value : null,
      max: typeof r.max === 'number' && Number.isFinite(r.max) ? r.max : null,
      note: typeof r.note === 'string' && r.note.trim() ? r.note.trim() : null,
      tone: typeof r.tone === 'string' && TONES.has(r.tone) ? (r.tone as AskAiVisualTone) : null,
    });
  }
  if (!rows.length) return null;
  return {
    kind: v.kind as AskAiVisualKind,
    caption: typeof v.caption === 'string' && v.caption.trim() ? v.caption.trim() : undefined,
    rows,
    extra: nested ? null : readAskAiVisual(v.extra, true),
  };
}
