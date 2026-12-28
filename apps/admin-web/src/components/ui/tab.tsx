export type TabItem<T extends string = string> = {
  id: T;
  label: string;
  disabled?: boolean;
};

export type TabProps<T extends string = string> = {
  items: TabItem<T>[];
  value: T;
  onChange: (id: T) => void;
  'aria-label'?: string;
  className?: string;
  /** Filter out items by permission predicate (future-safe). */
  isItemVisible?: (item: TabItem<T>) => boolean;
};

/**
 * Pill segment tabs (Linear-style). Avoids HeroUI ListContainer scroll chrome.
 */
export function Tab<T extends string = string>({
  items,
  value,
  onChange,
  'aria-label': ariaLabel = 'Tabs',
  className,
  isItemVisible,
}: TabProps<T>) {
  const visible = items.filter((item) => isItemVisible?.(item) ?? true);

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={['ui-tabs', 'admin-tabs', className].filter(Boolean).join(' ')}
    >
      {visible.map((item) => {
        const selected = item.id === value;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            id={`tab-${item.id}`}
            aria-selected={selected}
            disabled={item.disabled}
            className={`ui-tab admin-tab${selected ? ' is-active' : ''}`}
            onClick={() => {
              if (!item.disabled) onChange(item.id);
            }}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}
