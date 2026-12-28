import { createContext, useContext, type ReactNode } from 'react';
import { cn } from '../lib/utils.js';

const ToggleContext = createContext<{
  value?: string;
  onValueChange?: (value: string) => void;
}>({});

export function ToggleGroup({
  type: _type,
  value,
  onValueChange,
  className,
  children,
}: {
  type?: 'single' | 'multiple';
  value?: string;
  onValueChange?: (value: string) => void;
  className?: string;
  children: ReactNode;
}) {
  return (
    <ToggleContext.Provider value={{ value, onValueChange }}>
      <div className={cn('inline-flex flex-wrap gap-1', className)}>
        {children}
      </div>
    </ToggleContext.Provider>
  );
}

export function ToggleGroupItem({
  value,
  className,
  children,
}: {
  value: string;
  className?: string;
  children: ReactNode;
}) {
  const ctx = useContext(ToggleContext);
  const active = ctx.value === value;
  return (
    <button
      type="button"
      className={cn(
        'rounded-md border px-3 py-1 text-xs cursor-pointer',
        active
          ? 'border-blue-400 dark:border-blue-600 bg-blue-50 dark:bg-blue-900/20 text-blue-600'
          : 'border-brand-border bg-clm-surface hover:bg-brand-hover',
        className,
      )}
      onClick={() => ctx.onValueChange?.(value)}
    >
      {children}
    </button>
  );
}
