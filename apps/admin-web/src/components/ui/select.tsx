import { Label, ListBox, Select as HeroSelect } from '@heroui/react';

export type SelectOption = {
  id: string;
  label: string;
  description?: string;
};

export type SelectProps = {
  id?: string;
  label?: string;
  hint?: string;
  error?: string | null;
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
  className?: string;
  'aria-label'?: string;
  /** Wider filter-style control for toolbars */
  filter?: boolean;
  /** Raise popover above modals */
  popoverLayer?: 'default' | 'modal';
  /** Popover placement relative to the trigger (React Aria). */
  placement?: 'bottom' | 'bottom start' | 'bottom end' | 'top' | 'top start' | 'top end';
};

const EMPTY_KEY = '__empty__';

export function Select({
  id,
  label,
  hint,
  error,
  value,
  onChange,
  options,
  placeholder,
  disabled,
  required,
  className,
  'aria-label': ariaLabel,
  filter,
  popoverLayer = 'default',
  placement = 'bottom',
}: SelectProps) {
  const hasEmptyOption = options.some((o) => o.id === '');
  const selectedKey =
    value === '' || value == null ? (hasEmptyOption ? EMPTY_KEY : null) : value;
  const selectedLabel =
    options.find((opt) => opt.id === value)?.label ?? '';

  const control = (
    <HeroSelect
      id={id}
      selectedKey={selectedKey}
      onSelectionChange={(key) => {
        if (key == null || key === EMPTY_KEY) onChange('');
        else onChange(String(key));
      }}
      isDisabled={disabled}
      isRequired={required}
      placeholder={placeholder}
      aria-label={ariaLabel ?? label ?? placeholder}
      aria-invalid={Boolean(error) || undefined}
      className={['ui-select', filter ? 'ui-select-filter' : null, className]
        .filter(Boolean)
        .join(' ')}
    >
      <HeroSelect.Trigger
        className="ui-select-trigger"
        title={filter && selectedLabel ? selectedLabel : undefined}
      >
        <HeroSelect.Value className="ui-select-value" />
        <HeroSelect.Indicator className="ui-select-indicator" />
      </HeroSelect.Trigger>
      <HeroSelect.Popover
        placement={placement}
        className={`ui-select-popover${popoverLayer === 'modal' ? ' is-modal' : ''}`}
      >
        <ListBox className="ui-select-listbox">
          {options.map((opt) => {
            const optId = opt.id === '' ? EMPTY_KEY : opt.id;
            return (
              <ListBox.Item
                key={optId}
                id={optId}
                textValue={opt.label}
                className="ui-select-item"
              >
                <span className="ui-select-item-label">{opt.label}</span>
                {opt.description ? (
                  <span className="ui-select-item-desc">{opt.description}</span>
                ) : null}
              </ListBox.Item>
            );
          })}
        </ListBox>
      </HeroSelect.Popover>
    </HeroSelect>
  );

  if (!label && !hint && !error) return control;

  return (
    <div className="ui-field">
      {label ? (
        <Label htmlFor={id} className="ui-field-label">
          {label}
          {required ? <span aria-hidden> *</span> : null}
        </Label>
      ) : null}
      {control}
      {error ? <p className="ui-field-error">{error}</p> : null}
      {!error && hint ? <p className="ui-field-hint">{hint}</p> : null}
    </div>
  );
}
