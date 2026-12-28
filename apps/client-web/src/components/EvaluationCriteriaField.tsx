import { useMemo } from 'react';
import { Button } from '../features/form-builder/ui/button.js';
import { Input } from '../features/form-builder/ui/input.js';

interface EvaluationCriteriaRow {
  id: string;
  criteria: string;
  description: string;
  weight: number | '';
  score: number | '';
}

interface EvaluationCriteriaValue {
  rows: EvaluationCriteriaRow[];
}

interface Props {
  value: unknown;
  onChange: (v: unknown) => void;
  disabled?: boolean;
}

const MAX_WEIGHT = 100;

function uid() {
  return Math.random().toString(36).slice(2, 10);
}

function emptyRow(): EvaluationCriteriaRow {
  return { id: uid(), criteria: '', description: '', weight: '', score: 100 };
}

function toNumber(value: number | '' | undefined): number {
  if (value === '' || value === undefined) return 0;
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

function normalizeValue(value: unknown): EvaluationCriteriaValue {
  const raw = value as Partial<EvaluationCriteriaValue> | undefined;
  if (!raw?.rows || !Array.isArray(raw.rows) || raw.rows.length === 0) {
    return { rows: [emptyRow()] };
  }

  return {
    rows: raw.rows.map((row) => ({
      id: row.id || uid(),
      criteria: row.criteria ?? '',
      description: row.description ?? '',
      weight: row.weight === '' ? '' : toNumber(row.weight),
      score: row.score === '' ? '' : toNumber(row.score),
    })),
  };
}

function rowWeightedScore(row: EvaluationCriteriaRow): number {
  return (toNumber(row.score) * toNumber(row.weight)) / 100;
}

export function EvaluationCriteriaField({ value, onChange, disabled }: Props) {
  const model = useMemo(() => normalizeValue(value), [value]);
  const rows = model.rows;
  const totalWeight = rows.reduce((sum, row) => sum + toNumber(row.weight), 0);
  const overallScore = rows.reduce((sum, row) => sum + rowWeightedScore(row), 0);
  const isWeightAtOrOverLimit = totalWeight >= MAX_WEIGHT;
  const isWeightExceeded = totalWeight > MAX_WEIGHT;

  function patchRows(nextRows: EvaluationCriteriaRow[]) {
    onChange({ rows: nextRows });
  }

  function updateRow(
    rowId: string,
    patch: Partial<
      Pick<EvaluationCriteriaRow, 'criteria' | 'description' | 'weight' | 'score'>
    >,
  ) {
    const current = rows.find((row) => row.id === rowId);
    if (!current) return;

    let nextWeight = patch.weight ?? current.weight;
    let nextScore = patch.score ?? current.score;

    if (nextScore !== '') nextScore = clamp(toNumber(nextScore), 0, 100);
    if (nextWeight !== '') {
      const otherWeightTotal = rows
        .filter((row) => row.id !== rowId)
        .reduce((sum, row) => sum + toNumber(row.weight), 0);
      const maxForThisRow = Math.max(0, MAX_WEIGHT - otherWeightTotal);
      nextWeight = clamp(toNumber(nextWeight), 0, maxForThisRow);
    }

    patchRows(
      rows.map((row) =>
        row.id === rowId
          ? {
            ...row,
            ...patch,
            weight: nextWeight,
            score: nextScore,
          }
          : row,
      ),
    );
  }

  function addRow() {
    if (isWeightAtOrOverLimit) return;
    patchRows([...rows, emptyRow()]);
  }

  function removeRow(rowId: string) {
    if (rows.length <= 1) return;
    patchRows(rows.filter((row) => row.id !== rowId));
  }

  function rowActions(rowId: string, isLastRow: boolean, sizeClass: string) {
    return (
      <div className="flex items-center gap-1.5">
        {rows.length > 1 && (
          <Button
            type="button"
            variant="outline"
            className={`${sizeClass} !rounded-full !border-red-400 !bg-red-50 !p-0 !text-red-600`}
            onClick={() => removeRow(rowId)}
            disabled={disabled}
            title="Remove row"
            aria-label="Remove row"
          >
            −
          </Button>
        )}
        {isLastRow && !isWeightAtOrOverLimit && (
          <Button
            type="button"
            variant="outline"
            className={`${sizeClass} !rounded-full !border-green-500 !bg-green-50 !p-0 !text-green-700`}
            onClick={addRow}
            disabled={disabled}
            title="Add row"
            aria-label="Add row"
          >
            +
          </Button>
        )}
      </div>
    );
  }

  function weightMessages() {
    return (
      <>
        {isWeightExceeded && (
          <p className="mt-2 text-xs text-destructive lg:mt-1">
            Total weight cannot exceed 100%. Please reduce one or more values.
          </p>
        )}
        {totalWeight === MAX_WEIGHT && (
          <p className="mt-2 text-xs text-amber-600 lg:mt-1">
            Total weight reached 100%. Add action is disabled.
          </p>
        )}
      </>
    );
  }

  return (
    <div className="w-full space-y-3">
      {/* Mobile / tablet: 2-column card — Criteria | Description, then Weight | Max Score */}
      <div className="space-y-3 lg:hidden">
        {rows.map((row, index) => {
          const isLastRow = index === rows.length - 1;
          return (
            <div
              key={row.id}
              className="rounded-xl border border-brand-border bg-clm-surface p-3 shadow-sm"
            >
              <div className="mb-3 flex items-center justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Criterion {index + 1}
                </p>
                {rowActions(row.id, isLastRow, '!h-8 !w-8')}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">
                    Criteria Name
                  </label>
                  <Input
                    value={row.criteria}
                    onChange={(e) =>
                      updateRow(row.id, { criteria: e.target.value })
                    }
                    placeholder="Name..."
                    disabled={disabled}
                    className="!h-10"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">
                    Description
                  </label>
                  <Input
                    value={row.description}
                    onChange={(e) =>
                      updateRow(row.id, { description: e.target.value })
                    }
                    placeholder="Describe this criterion..."
                    disabled={disabled}
                    className="!h-10"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">
                    Weight
                  </label>
                  <Input
                    type="number"
                    min={0}
                    max={100}
                    value={row.weight}
                    onChange={(e) =>
                      updateRow(row.id, {
                        weight:
                          e.target.value === '' ? '' : Number(e.target.value),
                      })
                    }
                    disabled={disabled}
                    className="!h-10"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">
                    Maximum Score
                  </label>
                  <Input
                    type="number"
                    min={0}
                    max={100}
                    value={100}
                    disabled={true}
                    readOnly={true}
                    className="!h-10"
                  />
                </div>
              </div>
            </div>
          );
        })}

        <div className="rounded-xl border border-brand-border bg-brand-hover p-3">
          <div className="flex items-center justify-between gap-3 text-sm font-semibold">
            <span>Total Weight</span>
            <span
              className={`tabular-nums ${isWeightExceeded ? 'text-destructive' : ''}`}
            >
              {totalWeight.toFixed(2)}%
            </span>
          </div>
          <div className="mt-2 flex items-center justify-between gap-3 text-sm font-semibold">
            <span>Overall Score</span>
            <span className="tabular-nums">{overallScore.toFixed(2)}</span>
          </div>
          {weightMessages()}
        </div>
      </div>

      {/* Desktop: single-line table */}
      <div className="hidden overflow-hidden rounded-lg border border-brand-border lg:block">
        <div className="space-y-2 p-3">
          <div className="grid grid-cols-12 items-center gap-2 text-xs font-semibold text-muted-foreground">
            <div className="col-span-3">Criteria Name</div>
            <div className="col-span-4">Description</div>
            <div className="col-span-2">Weight</div>
            <div className="col-span-2">Maximum Score</div>
            <div className="col-span-1">Actions</div>
          </div>

          {rows.map((row, index) => {
            const isLastRow = index === rows.length - 1;
            return (
              <div
                key={row.id}
                className="grid grid-cols-12 items-center gap-2"
              >
                <Input
                  value={row.criteria}
                  onChange={(e) =>
                    updateRow(row.id, { criteria: e.target.value })
                  }
                  placeholder="Name..."
                  disabled={disabled}
                  className="col-span-3 !h-10"
                />
                <Input
                  value={row.description}
                  onChange={(e) =>
                    updateRow(row.id, { description: e.target.value })
                  }
                  placeholder="Describe this criterion..."
                  disabled={disabled}
                  className="col-span-4 !h-10"
                />
                <Input
                  type="number"
                  min={0}
                  max={100}
                  value={row.weight}
                  onChange={(e) =>
                    updateRow(row.id, {
                      weight:
                        e.target.value === '' ? '' : Number(e.target.value),
                    })
                  }
                  disabled={disabled}
                  className="col-span-2 !h-10"
                />
                <Input
                  type="number"
                  min={0}
                  max={100}
                  value={100}
                  disabled={true}
                  readOnly={true}
                  className="col-span-2 !h-10"
                />
                <div className="col-span-1 flex">
                  {rowActions(row.id, isLastRow, '!h-6 !w-6')}
                </div>
              </div>
            );
          })}

          <div className="border-t border-brand-border pt-2">
            <div className="flex items-center justify-between gap-3 text-sm font-semibold">
              <span
                className={`tabular-nums ${isWeightExceeded ? 'text-destructive' : ''}`}
              >
                Total Weight: {totalWeight.toFixed(2)}%
              </span>
              <span className="tabular-nums">
                Overall Score: {overallScore.toFixed(2)}
              </span>
            </div>
            {weightMessages()}
          </div>
        </div>
      </div>
    </div>
  );
}
