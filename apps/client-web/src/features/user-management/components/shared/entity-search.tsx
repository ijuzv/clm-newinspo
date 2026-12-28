import { MagnifyingGlassIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { useTranslation } from '@clm/language';
import { fieldSearchInputClass } from '../../../../lib/field-styles.js';
import { cn } from '../../../form-builder/lib/utils.js';

export function EntitySearch({
  value,
  onChange,
  onSubmit,
  className,
  label,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  /** When set, the list query runs on Enter or clear — typing only updates the field. */
  onSubmit?: (v: string) => void;
  className?: string;
  label?: string;
  placeholder?: string;
}) {
  const { t } = useTranslation();

  return (
    <label className={cn('relative block min-w-0 w-full', className)}>
      <span className="sr-only">{label ?? t('userManagement:search')}</span>
      <MagnifyingGlassIcon
        className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-brand-ink/45"
        aria-hidden
      />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== 'Enter' || !onSubmit) return;
          e.preventDefault();
          onSubmit(e.currentTarget.value);
        }}
        placeholder={placeholder ?? t('userManagement:searchPlaceholder')}
        className={`${fieldSearchInputClass} placeholder:text-[10px] sm:placeholder:text-sm`}
      />
      {value.length > 0 ? (
        <button
          type="button"
          onClick={() => {
            onChange('');
            onSubmit?.('');
          }}
          className="absolute end-2 top-1/2 flex h-6 w-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md bg-red-100 text-red-400"
          aria-label={t('userManagement:clearSearch')}
        >
          <XMarkIcon className="h-3.5 w-3.5" aria-hidden />
        </button>
      ) : null}
    </label>
  );
}
