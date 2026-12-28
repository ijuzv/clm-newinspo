import { cn } from '../../../features/form-builder/lib/utils.js';
import { ntCardClass } from '../../../features/notification-templates/styles/nt-styles.js';
import {
  umPrimaryBtnClass,
  umSecondaryBtnClass,
} from '../../../features/user-management/components/shared/um-styles.js';

/** Theme-aligned button classNames for connector cards & modals. */
export const connectorBtn = {
  primary: cn(umPrimaryBtnClass, 'w-full cursor-pointer font-medium'),
  secondary: cn(umSecondaryBtnClass, 'w-full cursor-pointer font-medium'),
  inlinePrimary: cn(umPrimaryBtnClass, 'cursor-pointer font-medium'),
  inlineSecondary: cn(umSecondaryBtnClass, 'cursor-pointer font-medium'),
} as const;

/** Same card chrome as workflow builder list (`ntCardClass`). */
export const connectorStyles = {
  card: cn(ntCardClass, 'h-full gap-0'),
  iconWell:
    'flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary dark:bg-primary/15',
  category: 'text-brand-ink/45 text-[11px] font-medium uppercase tracking-wider',
  title: 'text-foreground text-sm font-semibold leading-snug',
  description: 'text-brand-muted text-xs leading-relaxed',
  meta: 'text-brand-muted text-xs',
  inset: 'rounded-lg bg-brand-hover/70 px-2.5 py-2 dark:bg-brand-hover/5',
  badge:
    'bg-primary/10 text-primary inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium',
  section: 'flex flex-col gap-4',
  sectionTitle: 'text-foreground text-base font-semibold tracking-tight',
  sectionSubtitle: 'text-brand-muted text-sm',
  empty:
    'border-brand-border rounded-xl border border-dashed bg-brand-hover/60 px-6 py-14 text-center dark:bg-brand-hover/5',
  modal: 'border-0 bg-clm-surface shadow-2xl',
  panel: 'rounded-xl bg-brand-hover/50 p-3 dark:bg-brand-hover/5',
  input:
    'border-brand-border bg-clm-surface focus:border-brand-border focus:ring-brand-border/60 dark:border-brand-border/20',
} as const;

export function buildConnectorName(
  typeLabel: string,
  existingCount: number,
): string {
  if (existingCount <= 0) return typeLabel;
  return `${typeLabel} ${existingCount + 1}`;
}
