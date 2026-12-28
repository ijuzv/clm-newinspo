import { Input as HeroInput, InputGroup, Label } from '@heroui/react';
import type { KeyboardEvent, ReactNode, WheelEvent } from 'react';

export type InputProps = {
  id?: string;
  label?: string;
  hint?: string;
  error?: string | null;
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  onValueChange?: (value: string) => void;
  placeholder?: string;
  type?: string;
  name?: string;
  required?: boolean;
  disabled?: boolean;
  readOnly?: boolean;
  autoComplete?: string;
  pattern?: string;
  min?: number | string;
  max?: number | string;
  step?: number | string;
  className?: string;
  fullWidth?: boolean;
  'aria-label'?: string;
  /** Optional control rendered inside the input (end). When set, uses InputGroup. */
  endAction?: ReactNode;
  /** Convenience: search button inside input. Ignored if endAction is set. */
  searchAction?: {
    label?: string;
    onPress: () => void;
    isDisabled?: boolean;
  };
};

/**
 * Text field with optional in-input end action (e.g. Search button).
 */
export function Input({
  id,
  label,
  hint,
  error,
  value,
  defaultValue,
  onChange,
  onValueChange,
  placeholder,
  type = 'text',
  name,
  required,
  disabled,
  readOnly,
  autoComplete,
  pattern,
  min,
  max,
  step,
  className,
  fullWidth = true,
  'aria-label': ariaLabel,
  endAction,
  searchAction,
}: InputProps) {
  const isNumber = type === 'number';

  const handleChange = (next: string) => {
    onChange?.(next);
    onValueChange?.(next);
  };

  // Match client-web: no spinner/scroll/arrow stepping on number fields.
  const handleNumberKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (!isNumber) return;
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
    }
  };

  const handleNumberWheel = (e: WheelEvent<HTMLInputElement>) => {
    if (!isNumber) return;
    e.currentTarget.blur();
  };

  const suffix =
    endAction ??
    (searchAction ? (
      <button
        type="button"
        className="ui-input-suffix-btn"
        disabled={searchAction.isDisabled || disabled}
        onClick={searchAction.onPress}
      >
        {searchAction.label ?? 'Search'}
      </button>
    ) : null);

  const control = suffix ? (
    <InputGroup
      fullWidth={fullWidth}
      className="ui-input-group"
      isDisabled={disabled}
    >
      <InputGroup.Input
        id={id}
        name={name}
        type={type}
        value={value}
        defaultValue={defaultValue}
        placeholder={placeholder}
        required={required}
        readOnly={readOnly}
        autoComplete={autoComplete}
        pattern={pattern}
        min={min}
        max={max}
        step={step}
        aria-label={ariaLabel ?? label}
        aria-invalid={Boolean(error) || undefined}
        onChange={(e) => handleChange(e.target.value)}
        onWheel={handleNumberWheel}
        onKeyDown={(e) => {
          handleNumberKeyDown(e);
          if (e.key === 'Enter' && searchAction) {
            e.preventDefault();
            searchAction.onPress();
          }
        }}
      />
      <InputGroup.Suffix>{suffix}</InputGroup.Suffix>
    </InputGroup>
  ) : (
    <HeroInput
      id={id}
      name={name}
      type={type}
      value={value}
      defaultValue={defaultValue}
      placeholder={placeholder}
      required={required}
      disabled={disabled}
      readOnly={readOnly}
      autoComplete={autoComplete}
      pattern={pattern}
      min={min}
      max={max}
      step={step}
      aria-label={ariaLabel ?? label}
      aria-invalid={Boolean(error) || undefined}
      fullWidth={fullWidth}
      className="ui-input"
      onChange={(e) => handleChange(e.target.value)}
      onKeyDown={handleNumberKeyDown}
      onWheel={handleNumberWheel}
    />
  );

  return (
    <div className={['ui-field', className].filter(Boolean).join(' ')}>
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
