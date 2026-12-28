import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDownIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { claimOverlay } from '../../../../lib/exclusive-overlay.js';
import { fieldChromeClass } from '../../../../lib/field-styles.js';
import { umChipClass, umSelectClass } from '../../../user-management/components/shared/um-styles.js';
import { NdaVerifiedIcon } from '../../../vendor-management/components/nda-verified-badge.js';
import type { ContractFilterOption } from './contract-list-filters.js';

type MultiSelectFieldProps = {
  label: string;
  options: ContractFilterOption[];
  selectedIds: string[];
  onChange: (ids: string[]) => void;
  searchable?: boolean;
  searchPlaceholder?: string;
  placeholder?: string;
};

export function MultiSelectField({
  label,
  options,
  selectedIds,
  onChange,
  searchable = false,
  searchPlaceholder,
  placeholder,
}: MultiSelectFieldProps): React.ReactElement {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const release = claimOverlay(() => setOpen(false));
    function onDocClick(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', onDocClick, true);
    return () => {
      release();
      document.removeEventListener('mousedown', onDocClick, true);
    };
  }, [open]);

  const selected = useMemo(
    () => options.filter((o) => selectedIds.includes(o.id)),
    [options, selectedIds],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return options;
    return options.filter((o) => o.label.toLowerCase().includes(q));
  }, [options, search]);

  function toggle(id: string) {
    if (selectedIds.includes(id)) {
      onChange(selectedIds.filter((x) => x !== id));
    } else {
      onChange([...selectedIds, id]);
    }
  }

  return (
    <div className="space-y-1.5" ref={rootRef}>
      <span className="text-brand-ink/70 text-xs font-medium">{label}</span>
      <div className="relative w-full">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className={`${umSelectClass} flex w-full items-center justify-between !pe-2 gap-2 rounded-lg`}
          aria-expanded={open}
        >
          <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-1 text-foreground">
            {selected.length === 0 ? (
              <span className="truncate text-brand-ink/45">
                {placeholder ?? 'Select…'}
              </span>
            ) : (
              selected.map((s, index) => (
                <span
                  key={s.id}
                  className="inline-flex min-w-0 items-center gap-1"
                >
                  {index > 0 ? <span>,</span> : null}
                  <span className="truncate">{s.label}</span>
                  {s.verified ? <NdaVerifiedIcon /> : null}
                </span>
              ))
            )}
          </span>
          <ChevronDownIcon
            className={`text-brand-ink/45 size-4 shrink-0 transition ${open ? 'rotate-180' : ''}`}
            aria-hidden
          />
        </button>

        {selected.length > 0 ? (
          <div className="mt-1.5 flex flex-wrap gap-1">
            {selected.map((s) => (
              <span key={s.id} className={umChipClass} title={s.label}>
                <span className="inline-flex min-w-0 items-center gap-1">
                  <span className="truncate">{s.label}</span>
                  {s.verified ? <NdaVerifiedIcon /> : null}
                </span>
                <button
                  type="button"
                  className="hover:text-foreground ms-0.5 shrink-0 cursor-pointer"
                  aria-label={`Remove ${s.label}`}
                  onClick={() => toggle(s.id)}
                >
                  <XMarkIcon className="h-3.5 w-3.5" aria-hidden />
                </button>
              </span>
            ))}
          </div>
        ) : null}

        {open ? (
          <div className="border-brand-border absolute z-30 mt-1 max-h-56 w-full overflow-hidden rounded-xl border bg-clm-surface dark:bg-clm-surface shadow-lg">
            {searchable ? (
              <div className="border-brand-border border-b !bg-clm-surface dark:!bg-clm-surface p-2">
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={searchPlaceholder ?? 'Search…'}
                  className={`clm-search-input h-8 w-full cursor-text rounded-lg border border-brand-border !bg-clm-surface px-2.5 text-base text-foreground outline-none dark:!bg-clm-surface sm:text-sm ${fieldChromeClass}`}
                />
              </div>
            ) : null}
            <ul
              className="max-h-44 overflow-y-auto !bg-clm-surface dark:!bg-clm-surface p-1"
              role="listbox"
            >
              {filtered.length === 0 ? (
                <li className="text-brand-ink/45 px-3 py-2 text-sm">No options</li>
              ) : (
                filtered.map((o) => {
                  const checked = selectedIds.includes(o.id);
                  return (
                    <li key={o.id}>
                      <label
                        className={`flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm outline-none hover:bg-gray-100 dark:hover:bg-gray-700 ${checked ? 'bg-gray-100 dark:bg-gray-700' : ''
                          }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggle(o.id)}
                          className="accent-primary cursor-pointer"
                        />
                        <span className="inline-flex min-w-0 items-center gap-1.5">
                          <span className="min-w-0 truncate" title={o.label}>
                            {o.label}
                          </span>
                          {o.verified ? <NdaVerifiedIcon /> : null}
                        </span>
                      </label>
                    </li>
                  );
                })
              )}
            </ul>
          </div>
        ) : null}
      </div>
    </div>
  );
}
