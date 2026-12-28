/** Rebuild display value from a typed response row. */
export function responseRowToValue(row: {
  optionValueRef: string | null;
  valueText: string | null;
  valueNum: number | null;
  valueBool: boolean | null;
  valueDate: Date | null;
  valueTs: Date | null;
  dateFrom: Date | null;
  dateTo: Date | null;
  dialCode: string | null;
  phoneNumber: string | null;
  currencyCode: string | null;
  optionLabel?: string | null;
}): unknown {
  if (row.optionValueRef) return row.optionLabel ?? row.optionValueRef;
  if (row.valueBool != null) return row.valueBool;
  if (row.valueNum != null) {
    if (row.currencyCode) {
      return { amount: row.valueNum, currency: row.currencyCode };
    }
    return row.valueNum;
  }
  if (row.dateFrom || row.dateTo) {
    return {
      from: row.dateFrom?.toISOString().slice(0, 10) ?? null,
      to: row.dateTo?.toISOString().slice(0, 10) ?? null,
    };
  }
  if (row.dialCode || row.phoneNumber) {
    return { dialCode: row.dialCode, number: row.phoneNumber };
  }
  if (row.valueDate) return row.valueDate.toISOString().slice(0, 10);
  if (row.valueTs) return row.valueTs.toISOString();
  return row.valueText;
}

export function toDisplayValue(value: unknown): string {
  if (value == null) return '';
  if (typeof value === 'string') {
    return value
      .replace(/<br\s*\/?>/gi, ' ')
      .replace(/<\/p>/gi, ' ')
      .replace(/<[^>]+>/g, '')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/\s+/g, ' ')
      .trim();
  }
  if (typeof value === 'number') return String(value);
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'object') {
    const o = value as Record<string, unknown>;
    if ('amount' in o) {
      return `${o.amount ?? ''}${o.currency ? ` ${o.currency}` : ''}`.trim();
    }
    if ('from' in o || 'to' in o) {
      return [o.from, o.to].filter(Boolean).join(' → ');
    }
    if ('number' in o) {
      return `${o.dialCode ?? ''} ${o.number ?? ''}`.trim();
    }
    try {
      return JSON.stringify(value);
    } catch {
      return '';
    }
  }
  return String(value);
}
