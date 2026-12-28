import { useEffect, useMemo, useRef, useState } from 'react';
import { fieldChromeClass } from '../../../lib/field-styles.js';
import type {
  FeedbackCategory,
  SentimentFilters,
  SentimentLabel,
} from '../api/types.js';

type SearchableOption = {
  id: string;
  label: string;
};

function SearchableFilter({
  label,
  value,
  allLabel,
  searchPlaceholder = 'Search…',
  options,
  onChange,
  className,
}: {
  label: string;
  value: string | null;
  allLabel: string;
  searchPlaceholder?: string;
  options: SearchableOption[];
  onChange: (value: string | null) => void;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const selectedLabel =
    value === null
      ? allLabel
      : (options.find((o) => o.id === value)?.label ?? allLabel);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const withAll = [{ id: '__all__', label: allLabel }, ...options];
    if (!q) return withAll;
    return withAll.filter((o) => o.label.toLowerCase().includes(q));
  }, [options, query, allLabel]);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) {
        setOpen(false);
        setQuery('');
      }
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [open]);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  return (
    <div
      ref={rootRef}
      className={`relative flex flex-col gap-1.5 text-sm ${className ?? ''}`}
    >
      <span className="text-xs font-medium text-brand-muted">{label}</span>
      <button
        type="button"
        className="flex h-10 w-full items-center justify-between rounded-lg border border-brand-border bg-clm-surface px-3 text-left text-sm text-foreground outline-none focus:border-brand"
        onClick={() => {
          setOpen((v) => !v);
          setQuery('');
        }}
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <span className="truncate">{selectedLabel}</span>
        <span className="ml-2 text-brand-ink/45">▾</span>
      </button>

      {open && (
        <div className="absolute top-[calc(100%+4px)] z-40 w-full overflow-hidden rounded-lg border border-brand-border bg-clm-surface shadow-lg">
          <div className="border-b border-brand-border p-2">
            <input
              ref={inputRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={searchPlaceholder}
              className={`clm-search-input h-9 w-full rounded-md border border-brand-border bg-clm-surface px-2 text-base outline-none sm:text-sm ${fieldChromeClass}`}
            />
          </div>
          <ul className="max-h-56 overflow-y-auto py-1" role="listbox">
            {filtered.length === 0 ? (
              <li className="px-3 py-2 text-sm text-brand-ink/45">No matches</li>
            ) : (
              filtered.map((item) => {
                const isAll = item.id === '__all__';
                const selected = isAll ? value === null : value === item.id;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={selected}
                      className={`flex w-full px-3 py-2 text-left text-sm hover:bg-brand-hover ${
                        selected
                          ? 'bg-[#EEF2FF]/70 font-medium text-brand dark:bg-brand/15 dark:text-brand-accent'
                          : 'text-foreground'
                      }`}
                      onClick={() => {
                        onChange(isAll ? null : item.id);
                        setOpen(false);
                        setQuery('');
                      }}
                    >
                      {item.label}
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        </div>
      )}
    </div>
  );
}

type VendorFilterProps = {
  value: string | null;
  options: { id: string; name: string }[];
  labels: { vendor: string; all: string; search: string };
  onChange: (vendorId: string | null) => void;
};

export function VendorFilter({
  value,
  options,
  labels,
  onChange,
}: VendorFilterProps) {
  return (
    <SearchableFilter
      className="w-full max-w-xs"
      label={labels.vendor}
      value={value}
      allLabel={labels.all}
      searchPlaceholder={labels.search}
      options={options.map((v) => ({ id: v.id, label: v.name }))}
      onChange={onChange}
    />
  );
}

type TableFiltersProps = {
  filters: Pick<SentimentFilters, 'sentiment' | 'category'>;
  onChange: (patch: Partial<SentimentFilters>) => void;
  sentiments: SentimentLabel[];
  categories: FeedbackCategory[];
  labels: {
    sentiment: string;
    category: string;
    all: string;
    search: string;
  };
};

export function TableFilters({
  filters,
  onChange,
  sentiments,
  categories,
  labels,
}: TableFiltersProps) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:max-w-xl">
      <SearchableFilter
        label={labels.sentiment}
        value={filters.sentiment}
        allLabel={labels.all}
        searchPlaceholder={labels.search}
        options={sentiments.map((s) => ({
          id: s,
          label: s.replace('_', ' '),
        }))}
        onChange={(v) =>
          onChange({ sentiment: v === null ? null : (v as SentimentLabel) })
        }
      />
      <SearchableFilter
        label={labels.category}
        value={filters.category}
        allLabel={labels.all}
        searchPlaceholder={labels.search}
        options={categories.map((c) => ({ id: c, label: c }))}
        onChange={(v) =>
          onChange({ category: v === null ? null : (v as FeedbackCategory) })
        }
      />
    </div>
  );
}
