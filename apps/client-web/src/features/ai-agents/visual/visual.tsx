import type { ReactNode } from 'react';
import { DashboardDonut, DashboardHBar, DashboardLine } from '../../dashboard/components/dashboard-charts.js';
import type { AskAiVisual, AskAiVisualRow } from './picture.js';

function kpis(rows: AskAiVisualRow[]) {
  return (
    <div className="flex flex-wrap gap-3">
      {rows.map((row, index) => {
        const label = row.value != null && row.note ? `${row.label} ${row.note}` : row.label;
        const value = row.value != null ? row.value : (row.note ?? '');
        return (
          <div
            key={`${row.label}-${index}`}
            className="w-64 shrink-0 rounded-xl border border-brand-border bg-clm-surface px-3.5 py-3 shadow-[var(--clm-shadow-sm)]"
          >
            <p className="text-[0.6875rem] font-medium uppercase tracking-[0.06em] text-brand-ink/55">
              {label}
            </p>
            <p className="mt-0.5 text-xl font-semibold tabular-nums tracking-tight text-brand-ink">
              {typeof value === 'number' ? value.toLocaleString() : value}
            </p>
          </div>
        );
      })}
    </div>
  );
}

function Picture({ visual }: { visual: AskAiVisual }) {
  let body: ReactNode = null;
  if (visual.kind === 'stats') body = kpis(visual.rows);
  if (visual.kind === 'rank') {
    const rows = visual.rows
      .filter((row) => row.value != null)
      .map((row) => ({ name: row.label, value: row.value ?? 0 }));
    if (rows.length) body = <DashboardHBar rows={rows} empty="" />;
  }
  if (visual.kind === 'status') {
    const counts = new Map<string, number>();
    for (const row of visual.rows) {
      const name = row.note || 'Not set';
      counts.set(name, (counts.get(name) ?? 0) + 1);
    }
    const rows = [...counts.entries()].map(([name, value]) => ({ name, value }));
    if (rows.length) body = <DashboardDonut rows={rows} empty="" />;
  }
  if (visual.kind === 'timeline') {
    const points = [...visual.rows]
      .filter((row) => row.note && row.value != null && row.value > 0)
      .sort((a, b) => (a.note ?? '').localeCompare(b.note ?? ''));
    if (points.length) {
      body = (
        <DashboardLine
          categories={points.map((row) => row.note ?? '')}
          series={[{ name: 'Value', data: points.map((row) => row.value ?? 0) }]}
          empty=""
        />
      );
    }
  }
  if (!body) return null;
  return (
    <div>
      {body}
      {visual.caption ? <p className="text-brand-muted mt-1 text-xs">{visual.caption}</p> : null}
    </div>
  );
}

export function AskAiVisualView({ visual }: { visual?: AskAiVisual | null }) {
  if (!visual?.rows.length) return null;
  return (
    <div className="mt-3 flex flex-col gap-3">
      <Picture visual={visual} />
      {visual.extra?.rows.length ? <Picture visual={visual.extra} /> : null}
    </div>
  );
}
