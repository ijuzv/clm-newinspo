import { Label, TextArea as HeroTextArea } from '@heroui/react';

export type TextAreaProps = {
  id?: string;
  label?: string;
  hint?: string;
  error?: string | null;
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  placeholder?: string;
  name?: string;
  required?: boolean;
  disabled?: boolean;
  readOnly?: boolean;
  rows?: number;
  maxLength?: number;
  className?: string;
  'aria-label'?: string;
};

export function TextArea({
  id,
  label,
  hint,
  error,
  value,
  defaultValue,
  onChange,
  placeholder,
  name,
  required,
  disabled,
  readOnly,
  rows = 4,
  maxLength,
  className,
  'aria-label': ariaLabel,
}: TextAreaProps) {
  const field = (
    <HeroTextArea
      id={id}
      name={name}
      value={value}
      defaultValue={defaultValue}
      placeholder={placeholder}
      required={required}
      disabled={disabled}
      readOnly={readOnly}
      rows={rows}
      maxLength={maxLength}
      aria-label={ariaLabel ?? label}
      aria-invalid={Boolean(error) || undefined}
      className={['ui-textarea', className].filter(Boolean).join(' ')}
      onChange={(e) => onChange?.(e.target.value)}
    />
  );

  if (!label && !hint && !error) return field;

  return (
    <div className="ui-field">
      {label ? (
        <Label htmlFor={id} className="ui-field-label">
          {label}
          {required ? <span aria-hidden> *</span> : null}
        </Label>
      ) : null}
      {field}
      {error ? <p className="ui-field-error">{error}</p> : null}
      {!error && hint ? <p className="ui-field-hint">{hint}</p> : null}
    </div>
  );
}
