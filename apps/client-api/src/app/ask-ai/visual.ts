/**
 * Shared picture for Ask AI. Modules fill rows. The chat copies this beside summaryProse.
 * The page drawn is the rows returned, never the unseen remainder.
 */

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

export type ListPictureRow = {
  label: string;
  amount: number | null;
  status: string | null;
  /** YYYY-MM-DD */
  date: string | null;
  daysLeft: number | null;
};

const KINDS = new Set<string>(['stats', 'rank', 'status', 'timeline', 'workflow', 'bar', 'facts']);
const TONES = new Set<string>(['done', 'current', 'upcoming', 'overdue']);

export function asAskAiVisual(raw: unknown, nested = false): AskAiVisual | null {
  if (!raw || typeof raw !== 'object') return null;
  const v = raw as Record<string, unknown>;
  if (typeof v.kind !== 'string' || !KINDS.has(v.kind) || !Array.isArray(v.rows)) return null;
  const rows: AskAiVisualRow[] = [];
  for (const row of v.rows) {
    if (!row || typeof row !== 'object') continue;
    const r = row as Record<string, unknown>;
    if (typeof r.label !== 'string' || !r.label.trim()) continue;
    rows.push({
      label: r.label.trim().slice(0, 180),
      value: typeof r.value === 'number' && Number.isFinite(r.value) ? r.value : null,
      max: typeof r.max === 'number' && Number.isFinite(r.max) ? r.max : null,
      note: typeof r.note === 'string' && r.note.trim() ? r.note.trim().slice(0, 180) : null,
      tone: typeof r.tone === 'string' && TONES.has(r.tone) ? (r.tone as AskAiVisualTone) : null,
    });
    if (rows.length >= 100) break;
  }
  if (!rows.length) return null;
  return {
    kind: v.kind as AskAiVisualKind,
    caption: typeof v.caption === 'string' && v.caption.trim() ? v.caption.trim().slice(0, 80) : undefined,
    rows,
    extra: nested ? null : asAskAiVisual(v.extra, true),
  };
}

export function statVisual(label: string, value: number | string, note?: string): AskAiVisual {
  if (typeof value === 'number') {
    return { kind: 'stats', rows: [{ label, value, note: note ?? null }] };
  }
  return { kind: 'stats', rows: [{ label, note: value }] };
}

/** Contract, RFP, and proposal lists share this table. Empty totals draw nothing. */
export function listVisual(
  message: string,
  total: number,
  noun: string,
  rows: ListPictureRow[],
  today = new Date().toISOString().slice(0, 10),
): AskAiVisual | null {
  if (total <= 0 || !rows.length) return null;
  const q = message.toLowerCase();
  const howMany = /\bhow many\b|\bnumber of\b/.test(q);
  const waiting = /\bwaiting\b/.test(q);
  const named =
    /\bmy requests?\b/.test(q) ||
    /\bteam requests?\b/.test(q) ||
    /\bwaiting for my approval\b/.test(q) ||
    /\be-?sign\b/.test(q) ||
    /\bapproved requests?\b/.test(q);
  const dateQ = /\b(expir\w*|renew\w*|deadlines?|end dates?|by date)\b/.test(q);
  const soonest = /\bsoonest\b|\bexpiring soon\b|\bdays left\b/.test(q);
  const wantsList = /\b(list|show|give|recent|latest|top|bottom|lowest|highest|first|last)\b/.test(q);
  const caption = total > rows.length ? `Showing ${rows.length} of ${total}` : undefined;
  const stat: AskAiVisual = { kind: 'stats', rows: [{ label: 'Total', value: total, note: noun }] };

  if (howMany && !wantsList && !waiting && !named) return stat;

  const statuses = new Set(rows.map((row) => row.status).filter(Boolean));
  let body: AskAiVisual;
  if (soonest) {
    body = {
      kind: 'rank',
      caption,
      rows: rows.map((row) => ({
        label: row.label,
        value: row.daysLeft,
        note: row.date,
      })),
    };
  } else if (dateQ) {
    const marks = rows.filter((row) => row.date);
    body = marks.length
      ? {
          kind: 'timeline',
          caption,
          rows: marks.map((row) => ({
            label: row.label,
            value: row.amount,
            note: row.date,
            tone: row.date && row.date < today ? 'overdue' : null,
          })),
        }
      : rankBody(rows, caption);
  } else if (named && statuses.size > 1) {
    body = {
      kind: 'status',
      caption,
      rows: rows.map((row) => ({ label: row.label, note: row.status || 'Not set' })),
    };
  } else {
    body = rankBody(rows, caption);
  }

  return body;
}

function rankBody(rows: ListPictureRow[], caption?: string): AskAiVisual {
  return {
    kind: 'rank',
    caption,
    rows: rows.map((row) => ({
      label: row.label,
      value: row.amount,
      note: row.status,
    })),
  };
}
