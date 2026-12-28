/** Compact form / filter tokens — theme-aware (light + dark). */

import {
  fieldChromeClass,
  fieldDisabledClass,
} from '../../../../lib/field-styles.js';

/** Disabled / read-only fields: fill + border + muted text (no opacity wash). */
export { fieldDisabledClass as umFieldDisabledClass };

/** Disabled buttons / icon actions — still identifiable, not washed out. */
export const umControlDisabledClass =
  'disabled:pointer-events-none disabled:cursor-not-allowed disabled:border-brand-border/60 disabled:bg-brand-hover disabled:text-brand-ink/40 disabled:opacity-100 disabled:shadow-none';

export const umInputClass =
  `h-9 w-full rounded-lg border border-brand-border bg-clm-surface pe-3.5 ps-3.5 text-sm leading-5 text-brand-ink shadow-none outline-none transition-[border-color,box-shadow,background] duration-150 placeholder:text-brand-ink/45 ${fieldChromeClass}`;

/** Same chrome as umInputClass without fixed height — for `<textarea>`. */
export const umTextareaClass =
  `min-h-24 w-full rounded-lg border border-brand-border bg-clm-surface pe-3.5 ps-3.5 py-2 text-sm leading-5 text-brand-ink shadow-none outline-none transition-[border-color,box-shadow,background] duration-150 placeholder:text-brand-ink/45 ${fieldChromeClass}`;

export const umInputErrorClass =
  `h-9 w-full rounded-lg border border-red-500 bg-clm-surface pe-3.5 ps-3.5 text-sm leading-5 text-brand-ink shadow-none outline-none transition-[border-color,box-shadow] duration-150 placeholder:text-brand-ink/45 focus:border-red-500 focus:ring-2 focus:ring-red-500/20 ${fieldDisabledClass}`;

/** HeroUI Select trigger: kill global button:focus-visible outline; use data-focus-visible like RAC. */
const umSelectFocusClass =
  '!outline-none focus:!outline-none focus-visible:!outline-none outline-offset-0 focus:outline-offset-0 focus-visible:outline-offset-0 data-[focus-visible]:border-brand data-[focus-visible]:ring-2 data-[focus-visible]:ring-brand/20';

/** Shared trigger chrome — width set by umSelectClass / umFilterClass. */
const umSelectTriggerBaseClass =
  `select-trigger-bg h-9 min-h-9 cursor-pointer rounded-lg border border-brand-border bg-clm-surface pe-10 ps-3.5 text-sm leading-5 text-brand-ink shadow-none transition-[border-color,box-shadow,background] duration-150 ${fieldChromeClass} ${umSelectFocusClass}`;

export const umSelectClass = `${umSelectTriggerBaseClass} w-full`;

export const umSelectErrorClass =
  `h-9 min-h-9 w-full cursor-pointer rounded-lg border border-red-500 bg-clm-surface pe-10 ps-3.5 text-sm leading-5 text-brand-ink shadow-none !outline-none focus:!outline-none focus-visible:!outline-none outline-offset-0 transition-[border-color,box-shadow] duration-150 focus:border-red-500 focus:ring-2 focus:ring-red-500/20 data-[focus-visible]:border-red-500 data-[focus-visible]:ring-2 data-[focus-visible]:ring-red-500/20 ${fieldDisabledClass}`;

/** Full width below xl (mobile + tablet / iPad Pro); chip on desktop. */
export const umFilterClass =
  `${umSelectTriggerBaseClass} w-full max-w-full xl:w-40 xl:shrink-0`;

/** Open menu — same as focused input; beat base border + hover:border-brand/40 while pointer is over trigger. */
export const umSelectOpenClass =
  '!border-brand hover:!border-brand ring-2 !ring-2 ring-brand/20 hover:!ring-brand/20';

export const umFieldErrorClass = 'text-xs text-red-600 dark:text-red-400';

export const umRowLinkClass =
  'inline-flex size-8 cursor-pointer items-center justify-center rounded-lg text-brand-ink/60 transition-all duration-150 hover:bg-brand-hover hover:text-brand';

export const umRowIconClass = 'size-4 transition-transform duration-150';

export const SEARCH_INPUT_WIDTH = 'w-full min-w-0 lg:w-72';

export const umFormSectionClass =
  'space-y-4 rounded-xl border border-brand-border bg-clm-surface p-4 shadow-[var(--clm-shadow-sm)] sm:p-5';

export const umFormGridClass = 'grid min-w-0 gap-4 sm:grid-cols-2 [&>*]:min-w-0';

export const umReadOnlyInputClass =
  'h-9 w-full cursor-not-allowed rounded-lg border border-brand-border/70 bg-brand-hover pe-3.5 ps-3.5 text-sm leading-5 text-brand-ink/45 opacity-100 shadow-none';

export const umChipClass =
  'inline-flex max-w-full min-w-0 overflow-hidden rounded-full bg-brand/10 px-2.5 py-0.5 text-xs font-medium text-brand-accent';

export const umPrimaryBtnClass = 'cursor-pointer rounded-lg';

export const umSecondaryBtnClass = 'cursor-pointer rounded-lg';

export const umDangerBtnClass = 'cursor-pointer rounded-lg';

export const umPageSizeSelectClass =
  `select-trigger-bg h-8 min-h-8 w-[4.5rem] cursor-pointer rounded-lg border border-brand-border bg-clm-surface pe-8 ps-2.5 text-xs leading-5 text-brand-ink shadow-none transition-[border-color,box-shadow,background] duration-150 ${fieldChromeClass} ${umSelectFocusClass}`;

export const umPageSizeOptions = [10, 25, 50] as const;

export const umBackLinkClass =
  'inline-flex cursor-pointer items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium text-brand-ink transition-colors duration-150 hover:bg-brand-hover hover:text-brand';
