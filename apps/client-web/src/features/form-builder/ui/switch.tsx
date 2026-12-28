import type { CSSProperties, ReactNode } from 'react';
import { cn } from '../lib/utils.js';

/**
 * Compact boolean switch for form fields.
 * Inline layout (no HeroUI field column) so preview grid cells don't stretch.
 */
export function Switch({
  checked,
  onCheckedChange,
  disabled,
  id,
  children,
  color,
}: {
  checked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
  disabled?: boolean;
  id?: string;
  children?: ReactNode;
  /** Selected track color (e.g. field.valueColor). */
  color?: string;
}) {
  const selected = checked === true;
  const trackStyle: CSSProperties | undefined =
    selected && color ? { backgroundColor: color } : undefined;

  return (
    <span className="inline-flex shrink-0 items-center gap-2 leading-none">
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={selected}
        disabled={disabled}
        onClick={() => onCheckedChange?.(!selected)}
        className={cn(
          // Track: pill with inset padding (thin ring of track around thumb)
          'relative inline-flex h-5 w-10 shrink-0 cursor-pointer items-center rounded-full p-0.5',
          'border-0 transition-colors duration-200 ease-out',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:ring-offset-2',
          'disabled:cursor-not-allowed disabled:opacity-100 disabled:bg-brand-border/50',
          // Unselected — soft recessed track (theme-aware)
          !selected &&
            'bg-brand-border/50 shadow-[inset_0_1px_1px_rgba(0,0,0,0.08)]',
          // Selected — flat blue track
          selected && !color && 'bg-[#3b82f6]',
          selected && disabled && !color && 'bg-brand/40',
        )}
        style={trackStyle}
      >
        <span
          aria-hidden
          className={cn(
            // Thumb: slightly elongated pill (matches selected image)
            'pointer-events-none block h-4 w-5 rounded-full bg-clm-surface',
            'shadow-[0_1px_2px_rgba(0,0,0,0.16),0_0_1px_rgba(0,0,0,0.08)]',
            'transition-transform duration-200 ease-out will-change-transform',
            // w-10 (40) - p*2 (4) - thumb 20 = 16px → translate-x-4
            selected ? 'translate-x-4' : 'translate-x-0',
          )}
        />
      </button>
      {children}
    </span>
  );
}
