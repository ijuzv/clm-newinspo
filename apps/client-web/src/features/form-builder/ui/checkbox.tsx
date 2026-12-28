import { cn } from '../lib/utils.js';
import type { CSSProperties } from 'react';

/** Plain accessible checkbox — HeroUI v3 Checkbox is compound; keep this simple for forms. */
export function Checkbox({
  checked,
  onCheckedChange,
  disabled,
  className,
  id,
  accentColor,
  'aria-label': ariaLabel,
}: {
  checked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
  disabled?: boolean;
  className?: string;
  id?: string;
  /** Colours only the checked box dial — labels stay unchanged. */
  accentColor?: string;
  'aria-label'?: string;
}) {
  const isChecked = checked === true;

  if (!accentColor) {
    return (
      <input
        id={id}
        type="checkbox"
        aria-label={ariaLabel}
        checked={isChecked}
        disabled={disabled}
        className={cn(
          'mt-0.5 h-4 w-4 shrink-0 cursor-pointer rounded border-brand-border text-primary',
          'accent-[var(--heroui-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30',
          'disabled:cursor-not-allowed disabled:border-brand-border/60 disabled:bg-brand-hover disabled:opacity-100',
          className,
        )}
        onChange={(e) => onCheckedChange?.(e.target.checked)}
      />
    );
  }

  const dialStyle: CSSProperties = isChecked
    ? {
      borderColor: accentColor,
      backgroundColor: accentColor,
      backgroundImage: `url("data:image/svg+xml,%3Csvg viewBox='0 0 16 16' fill='white' xmlns='http://www.w3.org/2000/svg'%3E%3Cpath d='M12.207 4.793a1 1 0 010 1.414l-5 5a1 1 0 01-1.414 0l-2-2a1 1 0 011.414-1.414L6.5 9.086l4.293-4.293a1 1 0 011.414 0z'/%3E%3C/svg%3E")`,
      backgroundSize: '100% 100%',
      backgroundPosition: 'center',
      backgroundRepeat: 'no-repeat',
    }
    : {};

  return (
    <input
      id={id}
      type="checkbox"
      aria-label={ariaLabel}
      checked={isChecked}
      disabled={disabled}
      className={cn(
        'mt-0.5 h-4 w-4 shrink-0 cursor-pointer appearance-none rounded border border-brand-border bg-clm-surface',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30',
        'disabled:cursor-not-allowed disabled:border-brand-border/60 disabled:bg-brand-hover disabled:opacity-100',
        className,
      )}
      style={dialStyle}
      onChange={(e) => onCheckedChange?.(e.target.checked)}
    />
  );
}
