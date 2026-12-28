/** Notification Templates style tokens — theme-aware (light + dark). */

import {
  fieldChromeClass,
  fieldDisabledClass,
} from '../../../lib/field-styles.js';

const ntFieldBase =
  `border border-brand-border bg-clm-surface text-brand-ink outline-none transition-[border-color,box-shadow,background] duration-150 ${fieldChromeClass}`;

export const ntSelectClass = `${ntFieldBase} select-trigger-bg h-9 min-h-9 w-full cursor-pointer rounded-lg pe-10 ps-3.5 text-sm leading-5 data-[focus-visible]:border-brand data-[focus-visible]:ring-2 data-[focus-visible]:ring-brand/20`;

export const ntInputClass = `${ntFieldBase} h-9 w-full rounded-lg pe-3.5 ps-3.5 text-sm leading-5 placeholder:text-brand-ink/45`;

export const ntInputErrorClass =
  `h-9 w-full rounded-lg border border-red-500 bg-clm-surface pe-3.5 ps-3.5 text-sm leading-5 text-brand-ink outline-none transition-colors placeholder:text-brand-ink/45 focus:border-red-500 focus:ring-2 focus:ring-red-500/20 ${fieldDisabledClass}`;

export const ntSelectErrorClass =
  `h-9 min-h-9 w-full cursor-pointer rounded-lg border border-red-500 bg-clm-surface pe-10 ps-3.5 text-sm leading-5 text-brand-ink outline-none transition-colors focus:border-red-500 focus:ring-2 focus:ring-red-500/20 ${fieldDisabledClass}`;

export const ntFilterClass = `${ntSelectClass} w-40 shrink-0`;

export const ntFieldErrorClass = 'text-xs text-red-600 dark:text-red-400';

export const ntCardClass =
  'clm-surface-card relative flex min-w-0 w-full flex-col gap-2.5 overflow-hidden p-3 transition-all duration-150 hover:border-primary/25 hover:shadow-md sm:p-3.5';

export const ntFormSectionClass =
  'clm-surface-card space-y-4 p-4 sm:p-5';

export const ntPageSize = 9;

export const ntPageSizeOptions = [9, 18, 36] as const;

export const ntPageSizeSelectClass =
  `select-trigger-bg h-8 min-h-8 w-[4.5rem] cursor-pointer rounded-lg border border-brand-border bg-clm-surface pe-8 ps-2.5 text-xs leading-5 text-brand-ink outline-none transition-[border-color,box-shadow] ${fieldChromeClass}`;

export const ntRowLinkClass =
  'inline-flex size-8 cursor-pointer items-center justify-center rounded-full text-brand-ink transition-all duration-150 hover:bg-brand-hover hover:scale-105';

export const ntRowIconClass = 'size-4';

export const SEARCH_INPUT_WIDTH = 'w-full max-w-full sm:w-72';

export const ntBackLinkClass =
  'inline-flex cursor-pointer items-center gap-2 rounded-full px-3 py-1.5 text-sm font-medium text-brand-ink transition-colors hover:bg-brand-hover';
