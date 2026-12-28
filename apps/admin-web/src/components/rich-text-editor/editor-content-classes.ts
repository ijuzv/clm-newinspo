import { cn } from './cn.js';

/** Editor surface styles — explicit rules (no @tailwindcss/typography dependency). */
export const RICH_TEXT_EDITOR_CONTENT_CLASS = cn(
  'min-h-[7rem] px-3.5 py-3 text-sm leading-relaxed text-black outline-none',
  '[&_p]:my-1 [&_p:first-child]:mt-0 [&_p:last-child]:mb-0',
  '[&_h1]:my-2 [&_h1]:text-xl [&_h1]:font-bold [&_h1]:leading-tight',
  '[&_h2]:my-2 [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:leading-snug',
  '[&_h3]:my-1.5 [&_h3]:text-base [&_h3]:font-semibold [&_h3]:leading-snug',
  '[&_ul]:my-2 [&_ul]:list-disc [&_ul]:pl-5',
  '[&_ol]:my-2 [&_ol]:list-decimal [&_ol]:pl-5',
  '[&_li]:my-0.5 [&_li_p]:my-0',
  '[&_a]:cursor-pointer [&_a]:text-blue-600 [&_a]:underline',
  '[&_strong]:font-bold [&_em]:italic [&_u]:underline [&_s]:line-through',
  '[&_mark]:rounded-sm [&_mark]:px-0.5',
  '[&_p.is-editor-empty:first-child::before]:pointer-events-none',
  '[&_p.is-editor-empty:first-child::before]:float-left',
  '[&_p.is-editor-empty:first-child::before]:h-0',
  '[&_p.is-editor-empty:first-child::before]:text-black/40',
  '[&_p.is-editor-empty:first-child::before]:content-[attr(data-placeholder)]',
);

export const RICH_TEXT_SHELL_CLASS =
  'flex w-full max-w-full min-w-0 flex-col rounded-lg border border-black/10 bg-white shadow-sm outline-none transition-[border-color,box-shadow] duration-200';

export const RICH_TEXT_SHELL_INTERACTIVE_CLASS =
  'hover:border-black/25 focus-within:border-black/50 focus-within:ring-2 focus-within:ring-black/10';

export const RICH_TEXT_SHELL_DISABLED_CLASS =
  'cursor-not-allowed bg-black/[0.03] text-black/45 shadow-none';

export const RICH_TEXT_TOOLBAR_CLASS = cn(
  'z-10 flex shrink-0 items-center gap-0.5 rounded-t-lg border-b border-black/10 bg-black/[0.02] px-1.5 py-1',
  'overflow-x-auto overscroll-x-contain md:flex-wrap md:overflow-x-visible',
  '[scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
);

export const TOOLBAR_CONTROL_BASE =
  'text-black/65 transition-colors hover:bg-black/5 hover:text-black';

export const TOOLBAR_CONTROL_ACTIVE =
  'bg-black/10 text-black shadow-sm ring-1 ring-inset ring-black/15';

export const TOOLBAR_MENU_ROW_ACTIVE = 'bg-black/5 font-medium text-black';
