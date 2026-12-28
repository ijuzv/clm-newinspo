import {
  createContext,
  useContext,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { cn } from '../lib/utils.js';

const RadioContext = createContext<{
  value?: string;
  onValueChange?: (v: string) => void;
  name?: string;
  disabled?: boolean;
}>({});

export function RadioGroup({
  value,
  onValueChange,
  disabled,
  className,
  name,
  children,
}: {
  value?: string;
  onValueChange?: (value: string) => void;
  disabled?: boolean;
  className?: string;
  name?: string;
  children: ReactNode;
}) {
  return (
    <RadioContext.Provider
      value={{
        value,
        onValueChange: disabled ? undefined : onValueChange,
        name,
        disabled,
      }}
    >
      <div
        role="radiogroup"
        className={cn(className)}
        aria-disabled={disabled || undefined}
      >
        {children}
      </div>
    </RadioContext.Provider>
  );
}

export function RadioGroupItem({
  value,
  id,
  className,
  /** Colours only the checked radio dial — option labels stay unchanged. */
  accentColor,
}: {
  value: string;
  id?: string;
  className?: string;
  accentColor?: string;
}) {
  const ctx = useContext(RadioContext);
  const selected = ctx.value === value;

  if (!accentColor) {
    return (
      <input
        id={id}
        type="radio"
        name={ctx.name}
        className={cn(
          'h-4 w-4 shrink-0 cursor-pointer accent-primary',
          className,
        )}
        checked={selected}
        disabled={ctx.disabled}
        onChange={() => ctx.onValueChange?.(value)}
      />
    );
  }

  const dialStyle: CSSProperties = selected
    ? {
        borderColor: accentColor,
        backgroundImage: `radial-gradient(circle, ${accentColor} 0 38%, transparent 40%)`,
      }
    : {};

  return (
    <input
      id={id}
      type="radio"
      name={ctx.name}
      className={cn(
        'h-4 w-4 shrink-0 cursor-pointer appearance-none rounded-full border border-brand-border bg-clm-surface disabled:cursor-not-allowed disabled:border-brand-border/60 disabled:bg-brand-hover disabled:opacity-100',
        className,
      )}
      style={dialStyle}
      checked={selected}
      disabled={ctx.disabled}
      onChange={() => ctx.onValueChange?.(value)}
    />
  );
}
