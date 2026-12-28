import { parseJsonValue } from '../features/form-builder/lib/form-field-utils.js';
import { useMemo } from 'react';
import { Button } from '../features/form-builder/ui/button.js';
import { Input } from '../features/form-builder/ui/input.js';

interface PricingCriteriaRow {
  id: string;
  item: string;
  description: string;
  quantity: number | '';
  unitPrice: number | '';
}

interface PricingCriteriaValue {
  rows: PricingCriteriaRow[];
}

interface Props {
  value: unknown;
  onChange: (v: unknown) => void;
  disabled?: boolean;
}

function uid() {
  return Math.random().toString(36).slice(2, 10);
}

function emptyRow(): PricingCriteriaRow {
  return {
    id: uid(),
    item: '',
    description: '',
    quantity: '',
    unitPrice: '',
  };
}

function toNumber(value: number | '' | undefined): number {
  if (value === '' || value === undefined) return 0;
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function clampNonNegative(n: number): number {
  return Math.max(0, n);
}

function rowTotal(row: PricingCriteriaRow): number {
  return toNumber(row.quantity) * toNumber(row.unitPrice);
}

function formatMoney(n: number): string {
  return n.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function normalizeValue(value: unknown): PricingCriteriaValue {
  const raw = parseJsonValue(value) as Partial<PricingCriteriaValue> | undefined;
  if (!raw?.rows || !Array.isArray(raw.rows) || raw.rows.length === 0) {
    return { rows: [emptyRow()] };
  }

  return {
    rows: raw.rows.map((row) => ({
      id: row.id || uid(),
      item: row.item ?? '',
      description: row.description ?? '',
      quantity: row.quantity === '' ? '' : toNumber(row.quantity),
      unitPrice: row.unitPrice === '' ? '' : toNumber(row.unitPrice),
    })),
  };
}

function parseOptionalNumber(raw: string): number | '' {
  return raw === '' ? '' : Number(raw);
}

export function PricingCriteriaField({ value, onChange, disabled }: Props) {
  const model = useMemo(() => normalizeValue(value), [value]);
  const rows = model.rows;

  function patchRows(nextRows: PricingCriteriaRow[]) {
    onChange({ rows: nextRows });
  }

  function updateRow(
    rowId: string,
    patch: Partial<
      Pick<PricingCriteriaRow, 'item' | 'description' | 'quantity' | 'unitPrice'>
    >,
  ) {
    const current = rows.find((row) => row.id === rowId);
    if (!current) return;

    let nextQuantity = patch.quantity ?? current.quantity;
    let nextUnitPrice = patch.unitPrice ?? current.unitPrice;

    if (nextQuantity !== '')
      nextQuantity = clampNonNegative(toNumber(nextQuantity));
    if (nextUnitPrice !== '')
      nextUnitPrice = clampNonNegative(toNumber(nextUnitPrice));

    patchRows(
      rows.map((row) =>
        row.id === rowId
          ? {
              ...row,
              ...patch,
              quantity: nextQuantity,
              unitPrice: nextUnitPrice,
            }
          : row,
      ),
    );
  }

  function addRow() {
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
        {isLastRow && (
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

  return (
    <div className="w-full space-y-3">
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
                  Line item {index + 1}
                </p>
                {rowActions(row.id, isLastRow, '!h-8 !w-8')}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="col-span-2 space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">
                    Item / Service
                  </label>
                  <Input
                    value={row.item}
                    onChange={(e) =>
                      updateRow(row.id, { item: e.target.value })
                    }
                    placeholder="e.g. Development"
                    disabled={disabled}
                    className="!h-10"
                  />
                </div>
                <div className="col-span-2 space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">
                    Description
                  </label>
                  <Input
                    value={row.description}
                    onChange={(e) =>
                      updateRow(row.id, { description: e.target.value })
                    }
                    placeholder="Optional description..."
                    disabled={disabled}
                    className="!h-10"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">
                    Quantity
                  </label>
                  <Input
                    type="number"
                    min={0}
                    step={1}
                    value={row.quantity}
                    onChange={(e) =>
                      updateRow(row.id, {
                        quantity: parseOptionalNumber(e.target.value),
                      })
                    }
                    disabled={disabled}
                    className="!h-10"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">
                    Unit Price
                  </label>
                  <Input
                    type="number"
                    min={0}
                    step={0.01}
                    value={row.unitPrice}
                    onChange={(e) =>
                      updateRow(row.id, {
                        unitPrice: parseOptionalNumber(e.target.value),
                      })
                    }
                    placeholder="0.00"
                    disabled={disabled}
                    className="!h-10"
                  />
                </div>
                <div className="col-span-2 space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">
                    Total
                  </label>
                  <Input
                    value={formatMoney(rowTotal(row))}
                    readOnly
                    disabled
                    className="!h-10 tabular-nums"
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="hidden overflow-hidden rounded-lg border border-brand-border lg:block">
        <div className="space-y-2 p-3">
          <div className="grid grid-cols-12 items-center gap-2 text-xs font-semibold text-muted-foreground">
            <div className="col-span-3">Service</div>
            <div className="col-span-3">Description</div>
            <div className="col-span-2">Qty</div>
            <div className="col-span-2">Unit Price</div>
            <div className="col-span-1">Total</div>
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
                  value={row.item}
                  onChange={(e) => updateRow(row.id, { item: e.target.value })}
                  placeholder="Item..."
                  disabled={disabled}
                  className="col-span-3 !h-10"
                />
                <Input
                  value={row.description}
                  onChange={(e) =>
                    updateRow(row.id, { description: e.target.value })
                  }
                  placeholder="Description..."
                  disabled={disabled}
                  className="col-span-3 !h-10"
                />
                <Input
                  type="number"
                  placeholder="Qty..."
                  min={0}
                  step={1}
                  value={row.quantity}
                  onChange={(e) =>
                    updateRow(row.id, {
                      quantity: parseOptionalNumber(e.target.value),
                    })
                  }
                  disabled={disabled}
                  className="col-span-2 !h-10"
                />
                <Input
                  type="number"
                  min={0}
                  step={0.01}
                  value={row.unitPrice}
                  onChange={(e) =>
                    updateRow(row.id, {
                      unitPrice: parseOptionalNumber(e.target.value),
                    })
                  }
                  placeholder="0.00"
                  disabled={disabled}
                  className="col-span-2 !h-10"
                />
                <Input
                  value={formatMoney(rowTotal(row))}
                  readOnly
                  disabled
                  className="col-span-1 !h-10 tabular-nums"
                />
                <div className="col-span-1 flex">
                  {rowActions(row.id, isLastRow, '!h-6 !w-6')}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
