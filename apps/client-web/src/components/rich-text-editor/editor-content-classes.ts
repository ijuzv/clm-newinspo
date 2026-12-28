import { cn } from '../../features/form-builder/lib/utils.js';

/** Editor surface styles — explicit rules (no @tailwindcss/typography dependency). */
export const RICH_TEXT_EDITOR_CONTENT_CLASS = cn(
  'min-h-[7rem] px-3.5 py-3 text-sm leading-relaxed text-brand-ink outline-none',
  '[&_p]:my-1 [&_p:first-child]:mt-0 [&_p:last-child]:mb-0',
  '[&_h1]:my-2 [&_h1]:text-xl [&_h1]:font-bold [&_h1]:leading-tight',
  '[&_h2]:my-2 [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:leading-snug',
  '[&_h3]:my-1.5 [&_h3]:text-base [&_h3]:font-semibold [&_h3]:leading-snug',
  '[&_ul]:my-2 [&_ul]:list-disc [&_ul]:pl-5',
  '[&_ol]:my-2 [&_ol]:list-decimal [&_ol]:pl-5',
  '[&_li]:my-0.5 [&_li_p]:my-0',
  '[&_a]:cursor-pointer [&_a]:text-primary [&_a]:underline',
  '[&_strong]:font-bold [&_em]:italic [&_u]:underline [&_s]:line-through',
  '[&_mark]:rounded-sm [&_mark]:px-0.5',
  '[&_p.is-editor-empty:first-child::before]:pointer-events-none',
  '[&_p.is-editor-empty:first-child::before]:float-left',
  '[&_p.is-editor-empty:first-child::before]:h-0',
  '[&_p.is-editor-empty:first-child::before]:text-brand-ink/45',
  '[&_p.is-editor-empty:first-child::before]:content-[attr(data-placeholder)]',
  '[&_p.is-empty:first-child::before]:pointer-events-none',
  '[&_p.is-empty:first-child::before]:float-left',
  '[&_p.is-empty:first-child::before]:h-0',
  '[&_p.is-empty:first-child::before]:text-brand-ink/45',
  '[&_p.is-empty:first-child::before]:content-[attr(data-placeholder)]',
);

/** Shell layout + idle border (interactive chrome applied only when enabled). */
export const RICH_TEXT_SHELL_CLASS = cn(
  'flex w-full max-w-full min-w-0 flex-col rounded-lg border bg-clm-surface shadow-sm outline-none transition-[border-color,box-shadow,background] duration-200',
  'border-brand-border',
);

/** Hover / focus-within — omit when the editor is disabled. */
export const RICH_TEXT_SHELL_INTERACTIVE_CLASS = cn(
  'hover:border-brand/40 hover:bg-brand-hover/40',
  'focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/20',
);

/** Disabled fill — no hover shift (shell is a div, not :disabled). */
export const RICH_TEXT_SHELL_DISABLED_CLASS = cn(
  'cursor-not-allowed border-brand-border/70 bg-brand-hover text-brand-ink/45 shadow-none',
);

export const RICH_TEXT_TOOLBAR_CLASS = cn(
  'z-10 flex shrink-0 items-center gap-0.5 rounded-t-lg border-b border-brand-border bg-brand-hover px-1.5 py-1',
  'overflow-x-auto overscroll-x-contain touch-pan-x',
  'md:flex-wrap md:overflow-x-visible',
  '[-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
);

/** Shared toolbar control states — idle, hover, and selected/active. */
export const TOOLBAR_CONTROL_BASE = cn(
  'text-brand-ink/70 transition-colors',
  'hover:bg-brand-hover hover:text-brand-ink',
);

export const TOOLBAR_CONTROL_ACTIVE = cn(
  'bg-brand/15 text-brand shadow-sm',
  'ring-1 ring-inset ring-brand/25',
  'hover:bg-brand/15 hover:text-brand',
);

export const TOOLBAR_MENU_ROW_ACTIVE = cn(
  'bg-brand/10 font-medium text-brand',
);
