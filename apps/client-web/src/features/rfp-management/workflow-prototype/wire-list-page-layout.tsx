import type { ReactNode } from 'react';
import { MagnifyingGlassIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { Page, PageBody, PageHeader } from '../../../components/layout/page.js';
import { SegmentTabs } from '../../../components/segment-tabs.js';
import { fieldSearchInputClass } from '../../../lib/field-styles.js';
import {
  ListViewSwitcher,
  type ListViewMode,
} from '../../user-management/components/shared/entity-ui.js';

type TabItem = { id: string; label: string };

/** Shared chrome for RFP Workflow + Proposals list pages (contracts pattern). */
export function WireListPageLayout({
  title,
  description,
  icon,
  headerActions,
  tab,
  tabs,
  onTabChange,
  search,
  onSearchChange,
  searchPlaceholder,
  clearSearchLabel = 'Clear',
  viewMode,
  onViewModeChange,
  children,
}: {
  title: string;
  description?: string;
  icon?: React.ComponentType<React.SVGProps<SVGSVGElement>>;
  headerActions?: ReactNode;
  tab: string;
  tabs: TabItem[];
  onTabChange?: (id: string) => void;
  search: string;
  onSearchChange: (value: string) => void;
  searchPlaceholder: string;
  clearSearchLabel?: string;
  viewMode: ListViewMode;
  onViewModeChange: (mode: ListViewMode) => void;
  children: ReactNode;
}) {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <Page
        width="wide"
        className="flex min-h-0 flex-1 flex-col overflow-hidden"
      >
        <PageHeader
          title={title}
          description={description}
          icon={icon}
          actions={headerActions}
        />
        <PageBody className="flex min-h-0 flex-1 flex-col gap-4 overflow-hidden">
          <div className="flex shrink-0 flex-col gap-2 lg:flex-row lg:items-center lg:justify-between lg:gap-3">
            <SegmentTabs
              aria-label={title}
              items={tabs}
              value={tab}
              onChange={(id) => onTabChange?.(id)}
            />
            <div className="flex w-full shrink-0 flex-wrap items-center gap-1.5 lg:mb-1.5 lg:w-auto lg:justify-end">
              <label className="relative block min-w-0 flex-1 sm:w-52 sm:flex-none md:w-42">
                <span className="sr-only">{searchPlaceholder}</span>
                <MagnifyingGlassIcon
                  className="pointer-events-none absolute inset-y-0 start-3 my-auto h-4 w-4 text-brand-ink/45"
                  aria-hidden
                />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => onSearchChange(e.target.value)}
                  placeholder={searchPlaceholder}
                  className={`${fieldSearchInputClass} placeholder:text-[10px] sm:placeholder:text-sm`}
                />
                {search.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => onSearchChange('')}
                    className="absolute inset-y-0 end-2 my-auto flex h-6 w-6 cursor-pointer items-center justify-center rounded-md bg-red-100 text-red-400"
                    aria-label={clearSearchLabel}
                  >
                    <XMarkIcon className="h-3.5 w-3.5" aria-hidden />
                  </button>
                ) : null}
              </label>
              <ListViewSwitcher value={viewMode} onChange={onViewModeChange} />
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto scrollbar-none">
            {children}
          </div>
        </PageBody>
      </Page>
    </div>
  );
}
