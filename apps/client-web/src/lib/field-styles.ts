/**
 * Shared field chrome — hover / focus / disabled match form-builder Input.
 * Import these instead of re-copying Tailwind strings.
 */

export const fieldHoverClass =
  'hover:border-brand/40 hover:bg-brand-hover/40';

export const fieldFocusClass =
  'focus:border-brand focus:ring-2 focus:ring-brand/20';

export const fieldDisabledClass =
  'disabled:cursor-not-allowed disabled:border-brand-border/70 disabled:bg-brand-hover disabled:text-brand-ink/45 disabled:placeholder:text-brand-ink/30 disabled:opacity-100 disabled:shadow-none disabled:hover:border-brand-border/70 disabled:hover:bg-brand-hover disabled:focus:border-brand-border/70 disabled:focus:ring-0';

/** Base chrome without size/padding — compose with h-9 / h-10 / min-h etc. */
export const fieldChromeClass = `${fieldHoverClass} ${fieldFocusClass} ${fieldDisabledClass}`;

/**
 * Floating-label shell owns the border (inner control is borderless).
 * Hover locked when a descendant is disabled.
 */
export const fieldFloatingShellClass =
  `relative rounded-lg border border-brand-border bg-clm-surface shadow-sm transition-[border-color,box-shadow,background] duration-200 ${fieldHoverClass} has-[:disabled]:cursor-not-allowed has-[:disabled]:border-brand-border/70 has-[:disabled]:bg-brand-hover has-[:disabled]:shadow-none has-[:disabled]:hover:border-brand-border/70 has-[:disabled]:hover:bg-brand-hover has-[:disabled]:focus-within:border-brand-border/70 has-[:disabled]:focus-within:ring-0`;

export const fieldFloatingFocusClass = 'border-brand ring-2 ring-brand/20';

/** List/filter search with leading icon (ps-9) + clear affordance (pe-9). */
export const fieldSearchInputClass =
  `contract-search h-9 w-full rounded-md border border-brand-border bg-clm-surface ps-9 pe-9 text-sm outline-none transition-[border-color,box-shadow,background] duration-150 placeholder:text-brand-ink/45 ${fieldChromeClass}`;

/** Compact date/calendar trigger — same chrome as Input (compose with h-9 / h-10). */
export const fieldDateInputClass =
  `w-full min-w-0 cursor-pointer rounded-lg border border-brand-border bg-clm-surface px-3 text-sm shadow-sm outline-none transition-all duration-200 ${fieldChromeClass}`;
