import React, { useEffect, useState } from 'react';
import { ListBox, Select } from '@heroui/react';
import { claimOverlay } from '../../../lib/exclusive-overlay.js';
import {
  ntFilterClass,
  ntPageSizeSelectClass,
  ntSelectClass,
  ntSelectErrorClass,
} from '../styles/nt-styles.js';

export type NtSelectOption = {
  id: string;
  label: string;
};

type NtSelectProps = {
  value: string;
  onChange: (value: string) => void;
  options: NtSelectOption[];
  placeholder?: string;
  disabled?: boolean;
  error?: boolean;
  filter?: boolean;
  pageSize?: boolean;
  'aria-label'?: string;
  className?: string;
};

const EMPTY_KEY = '__empty__';

/** HeroUI Select for notification templates (nt-styles, not um-styles). */
export function NtSelect({
  value,
  onChange,
  options,
  placeholder,
  disabled,
  error,
  filter,
  pageSize,
  className,
  'aria-label': ariaLabel,
}: NtSelectProps) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    return claimOverlay(() => setOpen(false));
  }, [open]);

  const triggerClass = [
    error
      ? ntSelectErrorClass
      : pageSize
        ? ntPageSizeSelectClass
        : filter
          ? ntFilterClass
          : ntSelectClass,
    'flex items-center justify-between gap-2 text-start',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  const hasEmptyOption = options.some((o) => o.id === '');
  const selectedKey =
    value === '' || value == null ? (hasEmptyOption ? EMPTY_KEY : null) : value;

  return (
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
      <Select.Trigger className={triggerClass}>
        <Select.Value className="min-w-0 flex-1 truncate text-sm data-[placeholder]:text-brand-ink/45" />
        <Select.Indicator className="text-brand-muted size-4 shrink-0" />
      </Select.Trigger>
      <Select.Popover
        isNonModal
        placement="bottom"
        className="select-dropdown border-brand-border bg-clm-surface z-[1000] min-w-[var(--trigger-width)] overflow-hidden rounded-xl border shadow-lg"
      >
        <ListBox className="max-h-56 overflow-auto p-1">
          {options.map((opt) => {
            const id = opt.id === '' ? EMPTY_KEY : opt.id;
            return (
              <ListBox.Item
                key={id}
                id={id}
                textValue={opt.label}
                className="data-[selected=true]:bg-brand-hover hover:bg-brand-hover cursor-pointer rounded-lg px-3 py-2 text-sm outline-none"
              >
                <span className="block truncate" title={opt.label}>
                  {opt.label}
                </span>
              </ListBox.Item>
            );
          })}
        </ListBox>
      </Select.Popover>
    </Select>
  );
}
