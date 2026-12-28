import { useEffect, useId, useMemo, useRef, useState } from 'react';

export type MultiSelectOption = {
  id: string;
  label: string;
  description?: string;
  disabled?: boolean;
};

export type MultiSelectProps = {
  label?: string;
  hint?: string;
  error?: string | null;
  value: string[];
  onChange: (value: string[]) => void;
  options: MultiSelectOption[];
  disabled?: boolean;
  className?: string;
  placeholder?: string;
  /** Max selections; omit for unlimited */
  max?: number;
  /** Chips shown on the trigger before "+N" overflow */
  maxVisibleChips?: number;
};

/**
 * Dropdown multi-select (trigger chips + checkbox panel).
 * Checkboxes are plain bordered boxes — HeroUI Checkbox had near-invisible borders here.
 */
export function MultiSelect({
  label,
  hint,
  error,
  value,
  onChange,
  options,
  disabled,
  className,
  placeholder = 'Select…',
  max,
  maxVisibleChips = 2,
}: MultiSelectProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const selected = useMemo(() => new Set(value), [value]);

  useEffect(() => {
    if (!open) return;
    function onDoc(e: MouseEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [open]);

  function toggle(id: string) {
    if (disabled) return;
    const opt = options.find((o) => o.id === id);
    if (opt?.disabled) return;
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else {
      if (max != null && next.size >= max) return;
      next.add(id);
    }
    onChange([...next]);
  }

  function remove(id: string) {
    if (disabled) return;
    onChange(value.filter((v) => v !== id));
  }

  const selectedItems = options.filter((o) => selected.has(o.id));
  const visible = selectedItems.slice(0, maxVisibleChips);
  const overflow = Math.max(0, selectedItems.length - maxVisibleChips);

  return (
    <div
      ref={rootRef}
      className={['ui-field', 'ui-multiselect-field', className]
        .filter(Boolean)
        .join(' ')}
    >
      {label ? <p className="ui-field-label">{label}</p> : null}
      {hint ? <p className="ui-field-hint mb-2">{hint}</p> : null}
      <button
        type="button"
        className="ui-multiselect-trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        disabled={disabled}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="ui-multiselect-chips">
          {selectedItems.length === 0 ? (
            <span className="is-placeholder">{placeholder}</span>
          ) : null}
          {visible.map((item) => (
            <span key={item.id} className="ui-multiselect-chip">
              <span className="ui-multiselect-chip-label">{item.label}</span>
              <span
                role="button"
                tabIndex={0}
                aria-label={`Remove ${item.label}`}
                className="ui-multiselect-chip-remove"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  remove(item.id);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    e.stopPropagation();
                    remove(item.id);
                  }
                }}
              >
                ×
              </span>
            </span>
          ))}
          {overflow > 0 ? (
            <span className="ui-multiselect-chip is-overflow">+{overflow}</span>
          ) : null}
        </span>
        <span className="ui-multiselect-caret" aria-hidden>
          ▾
        </span>
      </button>
      {open ? (
        <ul id={listId} role="listbox" className="ui-multiselect-dropdown">
          {options.map((opt) => {
            const checked = selected.has(opt.id);
            const itemDisabled = disabled || opt.disabled;
            return (
              <li key={opt.id} className="ui-multiselect-item">
                <button
                  type="button"
                  role="option"
                  aria-selected={checked}
                  disabled={itemDisabled}
                  className="ui-multiselect-option"
                  onClick={() => toggle(opt.id)}
                >
                  <span
                    className={[
                      'ui-multiselect-check',
                      checked ? 'is-checked' : null,
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    aria-hidden
                  >
                    {checked ? '✓' : null}
                  </span>
                  <span className="ui-multiselect-option-text">
                    <span className="ui-multiselect-option-label">
                      {opt.label}
                    </span>
                    {opt.description ? (
                      <span className="ui-multiselect-desc">
                        {opt.description}
                      </span>
                    ) : null}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
      {error ? <p className="ui-field-error">{error}</p> : null}
    </div>
  );
}
