import { useEffect, useMemo, useState } from 'react';
import { ListBox, Select } from '@heroui/react';
import { MagnifyingGlassIcon } from '@heroicons/react/24/outline';
import { claimOverlay } from '../../../../lib/exclusive-overlay.js';
import {
  umFilterClass,
  umPageSizeSelectClass,
  umSelectClass,
  umSelectErrorClass,
  umSelectOpenClass,
} from './um-styles.js';

export type UmSelectOption = {
  id: string;
  label: string;
};

type UmSelectProps = {
  value: string;
  onChange: (value: string) => void;
  options: UmSelectOption[];
  placeholder?: string;
  disabled?: boolean;
  error?: boolean;
  /** Wider filter-style control */
  filter?: boolean;
  /** Compact rows-per-page control */
  pageSize?: boolean;
  /** Search box in the popover; filters options by label */
  searchable?: boolean;
  'aria-label'?: string;
  className?: string;
  /** Raise popover above modals */
  popoverLayer?: 'modal';
};

const EMPTY_KEY = '__empty__';

/**
 * HeroUI Select with consistent trigger padding and chevron spacing.
 * Empty value shows `placeholder` unless options include an empty id (filters).
 */
export function UmSelect({
  value,
  onChange,
  options,
  placeholder,
  disabled,
  error,
  filter,
  pageSize,
  searchable = false,
  className,
  'aria-label': ariaLabel,
  popoverLayer,
}: UmSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!open) {
      setQuery('');
      return;
    }
    return claimOverlay(() => setOpen(false));
  }, [open]);

  const triggerClass = [
    error
      ? umSelectErrorClass
      : pageSize
        ? umPageSizeSelectClass
        : filter
          ? umFilterClass
          : umSelectClass,
    open && !error ? umSelectOpenClass : null,
    'flex items-center justify-between gap-2 text-start',
  ]
    .filter(Boolean)
    .join(' ');

  const hasEmptyOption = options.some((o) => o.id === '');
  const selectedKey =
    value === '' || value == null ? (hasEmptyOption ? EMPTY_KEY : null) : value;

  const visibleOptions = useMemo(() => {
    if (!searchable) return options;
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((opt) => opt.label.toLowerCase().includes(q));
  }, [options, query, searchable]);

  // className is on the shell so callers can set equal widths in toolbars.
  // No p/-m offset — keeps h-9 selects vertically aligned with CTAs / switcher.
  const shellClass = [
    filter || pageSize
      ? 'min-w-0 max-w-full overflow-visible w-full'
      : 'min-w-0 w-full max-w-full overflow-visible',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={shellClass}>
      <Select
        selectedKey={selectedKey}
        isOpen={open}
        onOpenChange={setOpen}
        onSelectionChange={(key) => {
          if (key == null || key === EMPTY_KEY) onChange('');
          else onChange(String(key));
        }}
        isDisabled={disabled}
        placeholder={placeholder}
        aria-label={ariaLabel ?? placeholder}
        className="w-full min-w-0 max-w-full"
      >
        <Select.Trigger className={`${triggerClass} !bg-clm-surface dark:!bg-clm-surface !outline-none focus-visible:!outline-none`}>
          <Select.Value className="min-w-0 flex-1 truncate text-sm data-[placeholder]:text-gray-400" />
          <Select.Indicator className="text-gray-500 size-4 shrink-0" />
        </Select.Trigger>
        <Select.Popover
          className={`select-dropdown bg-clm-surface dark:bg-clm-surface border-gray-200 dark:border-brand-border min-w-[var(--trigger-width)] overflow-hidden rounded-xl border shadow-none ${
            popoverLayer === 'modal' ? 'z-[1200]' : 'z-[1000]'
          }`}
        >
          {searchable ? (
            <div className="border-b border-brand-border p-1.5">
              <label className="relative block">
                <span className="sr-only">Search</span>
                <MagnifyingGlassIcon
                  className="pointer-events-none absolute start-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-brand-ink/45"
                  aria-hidden
                />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => e.stopPropagation()}
                  placeholder="Search…"
                  className="h-8 w-full rounded-lg border border-brand-border bg-clm-surface pe-2.5 ps-8 text-sm text-brand-ink outline-none placeholder:text-brand-ink/45 focus:border-brand focus:ring-2 focus:ring-brand/20"
                  autoFocus
                />
              </label>
            </div>
          ) : null}
          <ListBox className="max-h-72 overflow-auto p-1 !bg-clm-surface dark:!bg-clm-surface [scrollbar-width:thin]">
            {visibleOptions.length === 0 ? (
              <div className="px-3 py-2 text-sm text-brand-muted">No matches</div>
            ) : (
              visibleOptions.map((opt) => {
                const id = opt.id === '' ? EMPTY_KEY : opt.id;
                return (
                  <ListBox.Item
                    key={id}
                    id={id}
                    textValue={opt.label}
                    className="data-[selected=true]:bg-gray-200 dark:data-[selected=true]:bg-gray-700 hover:bg-gray-50 dark:hover:bg-gray-900 cursor-pointer rounded-lg px-3 py-2 text-sm outline-none"
                  >
                    <span className="block truncate" title={opt.label}>
                      {opt.label}
                    </span>
                  </ListBox.Item>
                );
              })
            )}
          </ListBox>
        </Select.Popover>
      </Select>
    </div>
  );
}
