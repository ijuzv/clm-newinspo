function toNumber(value: unknown): number {
  if (value === '' || value == null) return 0;
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

export type PricingCriteriaRow = {
  description: string | null;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
};

export type PricingCriteriaDetail = {
  rows: PricingCriteriaRow[];
  grandTotal: number;
};

function parseStoredValue(value: unknown): unknown {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      try {
        return JSON.parse(trimmed) as unknown;
      } catch {
        return value;
      }
    }
  }
  return value;
}

function normalizeRows(value: unknown): PricingCriteriaRow[] {
  const parsed = parseStoredValue(value);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return [];
  }
  const rows = (parsed as { rows?: unknown }).rows;
  if (!Array.isArray(rows)) return [];
  return rows
    .filter(
      (row): row is Record<string, unknown> =>
        !!row && typeof row === 'object' && !Array.isArray(row),
    )
    .map((row) => {
      const quantity = toNumber(row.quantity);
      const unitPrice = toNumber(row.unitPrice);
      return {
        description:
          typeof row.description === 'string'
            ? row.description
            : row.description != null
              ? String(row.description)
              : null,
        quantity,
        unitPrice,
        lineTotal: quantity * unitPrice,
      };
    });
}

export function pricingCriteriaGrandTotal(rows: PricingCriteriaRow[]): number {
  return rows.reduce((sum, row) => sum + row.lineTotal, 0);
}

/** Normalized pricing block when enabled; `{}` when showPricingCriteria is not true. */
export function buildPricingCriteriaDetail(input: {
  showPricingCriteria: boolean | null | undefined;
  pricingFieldValue: unknown;
}): PricingCriteriaDetail | Record<string, never> {
  if (input.showPricingCriteria !== true) return {};
  const rows = normalizeRows(input.pricingFieldValue);
  return {
    rows,
    grandTotal: pricingCriteriaGrandTotal(rows),
  };
}
