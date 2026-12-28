import React, {
  cloneElement,
  useState,
  type CSSProperties,
  type ReactElement,
} from 'react';
import { labelColorStyle } from '../features/form-builder/lib/field-colors.js';
import { cn } from '../features/form-builder/lib/utils.js';
import {
  fieldFloatingFocusClass,
  fieldFloatingShellClass,
} from '../lib/field-styles.js';
import { FieldHelpIcon } from './FieldHelpIcon.js';

/** Strip border/shadow from inner control — wrapper owns the outline. */
export const INNER_CONTROL_CLASS =
  '!border-0 !bg-transparent !shadow-none !outline-none !ring-0 focus:!border-0 focus:!ring-0 focus-visible:!ring-0 focus-visible:ring-offset-0';

interface FloatingLabelOverlayProps {
  label: string;
  required?: boolean;
  floated: boolean;
  focused?: boolean;
  multiline?: boolean;
  labelColor?: string;
}

/** Label that rests on the top border when floated (Material outlined style). */
export function FloatingLabelOverlay({
  label,
  required,
  floated,
  focused,
  multiline,
  labelColor,
}: FloatingLabelOverlayProps) {
  const customLabel = labelColorStyle(labelColor);

  if (!floated) {
    return (
      <span
        aria-hidden
        className={cn(
          'pointer-events-none absolute left-3 z-10 max-w-[calc(100%-2.75rem)] truncate text-sm transition-all duration-200 ease-out',
          !labelColor && 'text-muted-foreground',
          multiline ? 'top-3' : 'top-1/2 -translate-y-1/2',
        )}
        style={customLabel}
      >
        {label}
        {required && <span className="text-destructive">*</span>}
      </span>
    );
  }

  return (
    <span
      aria-hidden
      className="pointer-events-none absolute left-2.5 top-0 z-20 max-w-[calc(100%-2.75rem)] -translate-y-1/2"
    >
      <span className="relative inline-flex max-w-full items-center">
        <span className="absolute -inset-x-1 inset-y-1/2 h-0.5 -translate-y-1/2 bg-clm-surface group-has-[:disabled]:bg-brand-hover" />
        <span
          className={cn(
            'relative z-[1] max-w-full truncate bg-clm-surface px-1.5 py-px text-xs font-normal leading-tight transition-colors duration-200 group-has-[:disabled]:bg-brand-hover group-has-[:disabled]:text-brand-ink/45',
            !labelColor &&
              (focused ? 'text-brand' : 'text-muted-foreground'),
          )}
          style={customLabel}
        >
          {label}
          {required && <span className="text-destructive">*</span>}
        </span>
      </span>
    </span>
  );
}

interface FloatingLabelFieldProps {
  label: string;
  required?: boolean;
  helpText?: string;
  hasValue: boolean;
  multiline?: boolean;
  labelColor?: string;
  valueColor?: string;
  className?: string;
  children: ReactElement<{
    className?: string;
    placeholder?: string;
    style?: CSSProperties;
  }>;
}

export function FloatingLabelField({
  label,
  required,
  helpText,
  hasValue,
  multiline = false,
  labelColor,
  valueColor,
  className,
  children,
}: FloatingLabelFieldProps) {
  const [focused, setFocused] = useState(false);
  const floated = focused || hasValue;
  const valueStyle = valueColor ? { color: valueColor } : undefined;

  const control = cloneElement(children, {
    className: cn(
      children.props.className,
      INNER_CONTROL_CLASS,
      'w-full transition-[padding] duration-200 ease-out',
      floated
        ? multiline
          ? 'min-h-[5rem] pt-4 pb-2'
          : 'h-9 pt-2.5 pb-1.5'
        : multiline
          ? 'min-h-[5rem] pt-3 pb-2'
          : 'h-9 py-2.5',
      helpText && 'pr-8',
    ),
    placeholder: floated ? children.props.placeholder : ' ',
    style: { ...children.props.style, ...valueStyle },
  });

  return (
    <div
      className={cn('group relative w-full', className)}
      onFocusCapture={() => setFocused(true)}
      onBlurCapture={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) {
          setFocused(false);
        }
      }}
    >
      <div
        className={cn(
          'clm-floating-control',
          fieldFloatingShellClass,
          focused && fieldFloatingFocusClass,
        )}
      >
        {control}
        <FloatingLabelOverlay
          label={label}
          required={required}
          floated={floated}
          focused={focused}
          multiline={multiline}
          labelColor={labelColor}
        />
        {helpText && (
          <FieldHelpIcon
            text={helpText}
            className={cn(
              'absolute right-2 z-30',
              floated ? 'top-3' : 'top-1/2 -translate-y-1/2',
            )}
          />
        )}
      </div>
    </div>
  );
}
