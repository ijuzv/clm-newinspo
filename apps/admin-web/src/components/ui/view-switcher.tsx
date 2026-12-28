import {
  Bars3Icon,
  Squares2X2Icon,
  TableCellsIcon,
} from '@heroicons/react/24/outline';

export type ViewMode = 'cards' | 'table' | 'list';

const OPTIONS: {
  mode: ViewMode;
  icon: typeof Squares2X2Icon;
  label: string;
}[] = [
  { mode: 'cards', icon: Squares2X2Icon, label: 'Cards' },
  { mode: 'table', icon: TableCellsIcon, label: 'Table' },
  { mode: 'list', icon: Bars3Icon, label: 'List' },
];

export function ViewSwitcher({
  value,
  onChange,
}: {
  value: ViewMode;
  onChange: (mode: ViewMode) => void;
}) {
  return (
    <div className="ui-view-switcher" role="group" aria-label="View mode">
      {OPTIONS.map(({ mode, icon: Icon, label }) => {
        const selected = value === mode;
        return (
          <button
            key={mode}
            type="button"
            className={`ui-view-switcher-btn${selected ? ' is-active' : ''}`}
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
