import { useTranslation } from '@clm/language';
import { formTypeLabel } from '../features/form-builder/lib/form-catalog.js';
import { cn } from '../features/form-builder/lib/utils.js';
import { Badge } from '../features/form-builder/ui/badge.js';

/** Outline tones — light + dark. Use with Badge variant="tone" (cn has no twMerge). */
const FORM_TYPE_BADGE_CLASS: Record<string, string> = {
  general:
    'border-sky-300 bg-sky-100 text-sky-800 dark:border-sky-800 dark:bg-sky-950/35 dark:text-sky-200',
  hr: 'border-rose-300 bg-rose-100 text-rose-800 dark:border-rose-800 dark:bg-rose-950/35 dark:text-rose-200',
  finance:
    'border-teal-300 bg-teal-100 text-teal-800 dark:border-teal-800 dark:bg-teal-950/35 dark:text-teal-200',
  it: 'border-cyan-300 bg-cyan-100 text-cyan-800 dark:border-cyan-800 dark:bg-cyan-950/35 dark:text-cyan-200',
  operations:
    'border-orange-300 bg-orange-100 text-orange-800 dark:border-orange-800 dark:bg-orange-950/35 dark:text-orange-200',
  legal:
    'border-indigo-300 bg-indigo-100 text-indigo-800 dark:border-indigo-800 dark:bg-indigo-950/35 dark:text-indigo-200',
  contract:
    'border-blue-300 bg-blue-100 text-blue-800 dark:border-blue-800 dark:bg-blue-950/35 dark:text-blue-200',
  questionnaire:
    'border-violet-300 bg-violet-100 text-violet-800 dark:border-violet-800 dark:bg-violet-950/35 dark:text-violet-200',
  rfp: 'border-rose-300 bg-rose-100 text-rose-800 dark:border-rose-800 dark:bg-rose-950/35 dark:text-rose-200',
  proposals:
    'border-emerald-300 bg-emerald-100 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/35 dark:text-emerald-200',
  evaluation:
    'border-fuchsia-300 bg-fuchsia-100 text-fuchsia-800 dark:border-fuchsia-800 dark:bg-fuchsia-950/35 dark:text-fuchsia-200',
};

const KNOWN_FORM_TYPES = Object.keys(FORM_TYPE_BADGE_CLASS);

export function FormTypeBadge({
  formType,
  className,
}: {
  formType: string;
  className?: string;
}) {
  const { t } = useTranslation();
  const key = formType.trim().toLowerCase();
  const label = KNOWN_FORM_TYPES.includes(key)
    ? t(`contracts:formType.${key}`)
    : formTypeLabel(formType);

  return (
    <Badge
      variant="tone"
      className={cn(
        'shrink-0 text-[10px]',
        FORM_TYPE_BADGE_CLASS[key] ??
          'border-brand-border bg-brand-hover text-brand-ink/70',
        className,
      )}
    >
      {label}
    </Badge>
  );
}
