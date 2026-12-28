/** Empty display for missing form answers in MSA PDF. */
export const MSA_EMPTY_VALUE = '—';

export type MsaPdfFieldMeta = {
  key: string;
  label: string;
  type: string | null;
  currencyCode?: string | null;
  options?: Array<{ id: string; optionValue: string }>;
};

const CURRENCY_SYMBOLS: Record<string, string> = {
  USD: '$',
  EUR: '€',
  GBP: '£',
  INR: '₹',
  JPY: '¥',
  CNY: '¥',
  CAD: 'CA$',
  AUD: 'A$',
  CHF: 'CHF',
  SGD: 'S$',
  EGP: 'E£',
};

function currencySymbol(code: string): string {
  return CURRENCY_SYMBOLS[code] ?? '';
}

function formatCurrencyAmount(
  amount: string,
  code: string,
): string {
  const symbol = currencySymbol(code);
  return symbol ? `${symbol}${amount} ${code}` : `${amount} ${code}`;
}

function isBlank(value: unknown): boolean {
  if (value == null) return true;
  if (typeof value === 'string') return value.trim() === '';
  if (Array.isArray(value)) return value.length === 0;
  return false;
}

/**
 * Type-aware display for MSA PDF field lines.
 * Empty values become {@link MSA_EMPTY_VALUE}.
 */
export function formatMsaFieldValue(
  field: MsaPdfFieldMeta,
  raw: unknown,
  budgetFallback?: { amount?: string | null; currency?: string | null },
): string {
  const type = field.type ?? '';

  if (type === 'currency') {
    let amount = '';
    let code =
      field.currencyCode?.trim() ||
      budgetFallback?.currency?.trim() ||
      'USD';
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
      const o = raw as { amount?: unknown; currency?: unknown };
      amount = String(o.amount ?? '').trim();
      const c = String(o.currency ?? '').trim();
      if (c) code = c;
    } else if (typeof raw === 'string' || typeof raw === 'number') {
      amount = String(raw).trim();
    }
    if (!amount && budgetFallback?.amount?.trim()) {
      amount = budgetFallback.amount.trim();
      if (budgetFallback.currency?.trim()) {
        code = budgetFallback.currency.trim();
      }
    }
    return amount ? formatCurrencyAmount(amount, code) : MSA_EMPTY_VALUE;
  }

  if (isBlank(raw)) return MSA_EMPTY_VALUE;

  if (type === 'phone') {
    if (typeof raw === 'object' && raw !== null && 'number' in raw) {
      const p = raw as { dialCode?: string; number?: string };
      const num = String(p.number ?? '').trim();
      if (!num) return MSA_EMPTY_VALUE;
      const dial = String(p.dialCode ?? '').trim();
      return dial ? `${dial} ${num}` : num;
    }
    return String(raw);
  }

  if (type === 'daterange') {
    if (typeof raw === 'object' && raw !== null && 'from' in raw) {
      const r = raw as { from?: string; to?: string };
      if (r.from && r.to) return `${r.from} → ${r.to}`;
      return r.from || r.to || MSA_EMPTY_VALUE;
    }
  }

  if (type === 'checkbox' || type === 'switch' || type === 'boolean') {
    if (typeof raw === 'boolean') return raw ? 'Yes' : 'No';
    if (raw === 'true' || raw === '1') return 'Yes';
    if (raw === 'false' || raw === '0') return 'No';
  }

  if (
    (type === 'select' ||
      type === 'radio' ||
      type === 'dropdown' ||
      type === 'multiselect') &&
    field.options?.length
  ) {
    const values = Array.isArray(raw) ? raw : [raw];
    const labels = values
      .map((v) => {
        const s = String(v ?? '').trim();
        if (!s) return '';
        const opt = field.options!.find(
          (o) => o.id === s || o.optionValue === s,
        );
        return opt?.optionValue ?? s;
      })
      .filter(Boolean);
    return labels.length ? labels.join(', ') : MSA_EMPTY_VALUE;
  }

  if (Array.isArray(raw)) {
    const parts = raw
      .map((item) => {
        if (item && typeof item === 'object' && 'name' in item) {
          return String((item as { name?: unknown }).name ?? '').trim();
        }
        if (item && typeof item === 'object' && 'originalFileName' in item) {
          return String(
            (item as { originalFileName?: unknown }).originalFileName ?? '',
          ).trim();
        }
        if (typeof item === 'string' || typeof item === 'number') {
          return String(item).trim();
        }
        return '';
      })
      .filter(Boolean);
    return parts.length ? parts.join(', ') : MSA_EMPTY_VALUE;
  }

  if (typeof raw === 'boolean') return raw ? 'Yes' : 'No';
  if (typeof raw === 'string' || typeof raw === 'number') {
    const s = String(raw).trim();
    return s || MSA_EMPTY_VALUE;
  }

  if (typeof raw === 'object' && raw !== null) {
    if ('code' in raw) {
      const code = String((raw as { code?: unknown }).code ?? '').trim();
      if (code) return code;
    }
    if ('label' in raw) {
      const label = String((raw as { label?: unknown }).label ?? '').trim();
      if (label) return label;
    }
    if ('name' in raw) {
      const name = String((raw as { name?: unknown }).name ?? '').trim();
      if (name) return name;
    }
  }

  return MSA_EMPTY_VALUE;
}
