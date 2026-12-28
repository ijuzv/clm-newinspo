import {
  Squares2X2Icon,
  TableCellsIcon,
  Bars3Icon,
} from '@heroicons/react/24/outline';
import { useTranslation } from '@clm/language';
import { cn } from '../../../form-builder/lib/utils.js';
import type { ListViewMode } from './list-view-mode.js';

const OPTIONS: {
  mode: ListViewMode;
  icon: typeof Squares2X2Icon;
  labelKey: string;
  fallback: string;
}[] = [
  {
    mode: 'cards',
    icon: Squares2X2Icon,
    labelKey: 'common:viewCards',
    fallback: 'Cards',
  },
  {
    mode: 'table',
    icon: TableCellsIcon,
    labelKey: 'common:viewTable',
    fallback: 'Table',
  },
  {
    mode: 'list',
    icon: Bars3Icon,
    labelKey: 'common:viewList',
    fallback: 'List',
  },
];

export function ListViewSwitcher({
  value,
  onChange,
  className,
}: {
  value: ListViewMode;
  onChange: (mode: ListViewMode) => void;
  className?: string;
}) {
  const { t } = useTranslation();

  return (
    <div
      className={cn('clm-view-switcher', className)}
      role="group"
      aria-label={t('common:viewMode', { defaultValue: 'View mode' })}
    >
      {OPTIONS.map(({ mode, icon: Icon, labelKey, fallback }) => {
        const label = t(labelKey, { defaultValue: fallback });
        const selected = value === mode;
        return (
          <button
            key={mode}
            type="button"
            className={cn(
              'clm-view-switcher-btn',
              selected && 'clm-view-switcher-btn--active',
            )}
            aria-pressed={selected}
            aria-label={label}
            title={label}
            onClick={() => onChange(mode)}
          >
            <Icon className="h-4 w-4" aria-hidden />
          </button>
        );
      })}
    </div>
  );
}
