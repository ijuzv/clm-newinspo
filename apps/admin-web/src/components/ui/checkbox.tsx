import { Checkbox as HeroCheckbox, Label } from '@heroui/react';
import type { ReactNode } from 'react';

export type CheckboxProps = {
  id?: string;
  label?: ReactNode;
  description?: ReactNode;
  checked?: boolean;
  defaultChecked?: boolean;
  onChange?: (checked: boolean) => void;
  disabled?: boolean;
  readOnly?: boolean;
  className?: string;
  'aria-label'?: string;
};

export function Checkbox({
  id,
  label,
  description,
  checked,
  defaultChecked,
  onChange,
  disabled,
  readOnly,
  className,
  'aria-label': ariaLabel,
}: CheckboxProps) {
  return (
    <div className={['ui-checkbox', className].filter(Boolean).join(' ')}>
      <HeroCheckbox
        id={id}
        isSelected={checked}
        defaultSelected={defaultChecked}
        isDisabled={disabled}
        isReadOnly={readOnly}
        aria-label={ariaLabel}
        onChange={onChange}
      >
        <HeroCheckbox.Content>
          <HeroCheckbox.Control>
            <HeroCheckbox.Indicator />
          </HeroCheckbox.Control>
          {label || description ? (
            <Label className="ui-checkbox-label">
              {label ? <span className="font-medium">{label}</span> : null}
              {description ? (
                <span className="ui-checkbox-desc">{description}</span>
              ) : null}
            </Label>
          ) : null}
        </HeroCheckbox.Content>
      </HeroCheckbox>
    </div>
  );
}
