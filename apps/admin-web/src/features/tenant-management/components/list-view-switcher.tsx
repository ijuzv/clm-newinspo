import {
  Bars3Icon,
  Squares2X2Icon,
  TableCellsIcon,
} from '@heroicons/react/24/outline';
import { useTranslation } from '@clm/language';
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
}: {
  value: ListViewMode;
  onChange: (mode: ListViewMode) => void;
}) {
  const { t } = useTranslation();

  return (
    <div
      className="admin-view-switcher"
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
            className={`admin-view-switcher-btn${selected ? ' is-active' : ''}`}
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
