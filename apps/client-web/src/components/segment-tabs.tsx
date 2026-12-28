import type { Key, ReactNode } from 'react';
import { Tabs, Tooltip } from '@heroui/react';
import { cn } from '../features/form-builder/lib/utils.js';

export type SegmentTabItem<T extends string = string> = {
  id: T;
  label: ReactNode;
  icon?: ReactNode;
  hint?: string;
};

/**
 * Segmented tab list (HeroUI primary Tabs, squared corners). Selection only — render panels yourself.
 */
export function SegmentTabs<T extends string>({
  items,
  value,
  onChange,
  'aria-label': ariaLabel,
  className,
}: {
  items: readonly SegmentTabItem<T>[];
  value: T;
  onChange: (id: T) => void;
  'aria-label': string;
  className?: string;
}) {
  return (
    <Tabs
      selectedKey={value}
      onSelectionChange={(key: Key) => onChange(String(key) as T)}
      className={cn('clm-segment-tabs w-fit max-w-full mb-2', className)}
    >
      <Tabs.ListContainer >
          <Tabs.List
            aria-label={ariaLabel}
            className="!bg-clm-canvas dark:!bg-clm-surface border border-brand-border/70"
          >
          {items.map((item) => (
            <Tabs.Tab key={item.id} id={item.id} className="gap-1.5 px-2">
              {item.hint ? (
                <Tooltip delay={200}>
                  <span className="inline-flex min-w-0 items-center gap-1.5">
                    {item.icon ? (
                      <span className="inline-flex size-4 shrink-0 items-center justify-center [&_svg]:size-4">
                        {item.icon}
                      </span>
                    ) : null}
                    <span className="truncate">{item.label}</span>
                  </span>
                  <Tooltip.Content
                    showArrow
                    placement="bottom"
                    className="max-w-xs text-sm"
                  >
                    <Tooltip.Arrow />
                    {item.hint}
                  </Tooltip.Content>
                </Tooltip>
              ) : (
                <>
                  {item.icon ? (
                    <span className="inline-flex size-4 shrink-0 items-center justify-center [&_svg]:size-4">
                      {item.icon}
                    </span>
                  ) : null}
                  <span className="truncate">{item.label}</span>
                </>
              )}
              <Tabs.Indicator className="!bg-clm-surface dark:!bg-gray-600" />
            </Tabs.Tab>
          ))}
        </Tabs.List>
      </Tabs.ListContainer>
    </Tabs>
  );
}
