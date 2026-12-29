import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearch } from '@tanstack/react-router';
import { useTranslation } from '@clm/language';
import { RFP_STATUS } from '@clm/workflow';
import {
  EyeIcon,
  FunnelIcon,
  InboxIcon,
  MagnifyingGlassIcon,
  PlusIcon,
  TableCellsIcon,
  SparklesIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import { Page, PageBody, PageHeader } from '../../../components/layout/page.js';
import { EmptyState } from '../../../components/empty-state.js';
import { SegmentTabs } from '../../../components/segment-tabs.js';
import { dropDownApi } from '../../form-builder/api/drop-down-api.js';
import { toast } from '../../form-builder/lib/toast.js';
import { Button } from '../../form-builder/ui/button.js';
import {
  PermissionGate,
  PERMISSIONS,
  RFP_TAB_PERMISSIONS,
  usePermissions,
} from '../../../lib/permissions/index.js';
import { fieldSearchInputClass } from '../../../lib/field-styles.js';
import { ListPagination } from '../../user-management/components/shared/entity-ui.js';
import {
  umRowIconClass,
  umRowLinkClass,
} from '../../user-management/components/shared/um-styles.js';
import {
  clampPageSize,
  pageSizeOptionsForTotal,
} from '../../contract-management/components/filters/page-size-options.js';
import { useRfpList } from '../api/queries.js';
import { RFP_DESIGN_LIST } from '../lib/rfp-design-mock.js';
import { RfpStatusBadge } from '../components/rfp-badges.js';
import { RfpDesignPactwatch } from '../components/design-preview/rfp-design-pactwatch.js';
import { RfpFilterSidebar } from '../filters/rfp-filter-sidebar.js';
import {
  EMPTY_RFP_FILTERS,
  countActiveRfpFilters,
  hasActiveRfpFilters,
  rfpFiltersToApiParams,
  type RfpListFilters,
} from '../filters/rfp-list-filters.js';
import { RFP_LIST_TABS, type RfpListTab } from '../lib/rfp-list-tabs.js';
import { formatAppDate } from '../../../lib/datetime/format-app-date.js';
import { translateRfpEnum } from '../lib/rfp-enum-i18n.js';
import type { RfpListItem } from '../lib/types.js';

type RfpListView = 'inbox' | 'table';
const RFP_VIEW_STORAGE_KEY = 'clm-rfp-list-view';

function readInitialRfpView(): RfpListView {
  if (typeof window === 'undefined') return 'inbox';
  return window.localStorage.getItem(RFP_VIEW_STORAGE_KEY) === 'table'
    ? 'table'
    : 'inbox';
}

/** Filter UI labels (spaces) + API codes — display-oriented, not only RFP_STATUS keys. */
const ALL_STATUSES = [
  RFP_STATUS.DRAFT,
  'pending approval',
  RFP_STATUS.PUBLISHED,
  RFP_STATUS.OPEN,
  'refer back',
  'under evaluation',
  RFP_STATUS.AWARDED,
  RFP_STATUS.REJECTED,
  RFP_STATUS.CANCELLED,
  RFP_STATUS.CLOSED,
  RFP_STATUS.NO_PROPOSALS_RECEIVED,
];

function pageToOffset(page: number, pageSize: number): number {
  return (page - 1) * pageSize + 1;
}

function rfpListEmptyMessage(
  t: (key: string, opts?: { defaultValue?: string }) => string,
  tab: RfpListTab,
  filtered: boolean,
): string {
  if (filtered) {
    return t('rfp:list.noMatches');
  }
  return t(`rfp:emptyTab.${tab}`, {
    defaultValue: t('rfp:empty'),
  });
}

export function RfpListPage(): React.ReactElement {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const {
    tabType: urlTab,
    page: urlPage,
    pageSize: urlPageSize,
  } = useSearch({
    from: '/protected/rfp-management',
  });
  const { can } = usePermissions();
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState<RfpListFilters>(EMPTY_RFP_FILTERS);
  const [filterOpen, setFilterOpen] = useState(false);
  const page = urlPage ?? 1;
  const pageSize = urlPageSize ?? 10;
  const [isStartingRfp, setIsStartingRfp] = useState(false);
  const [viewMode, setViewMode] = useState<RfpListView>(readInitialRfpView);
  /** Design check only — swap the live list for seeded mock rows in both views. */
  const [mockData, setMockData] = useState(false);

  function handleViewModeChange(next: RfpListView): void {
    setViewMode(next);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(RFP_VIEW_STORAGE_KEY, next);
    }
  }

  const allowedTabs = useMemo(
    () => RFP_LIST_TABS.filter((tab) => can(RFP_TAB_PERMISSIONS[tab])),
    [can],
  );
  const activeTab: RfpListTab =
    urlTab && allowedTabs.includes(urlTab)
      ? urlTab
      : (allowedTabs[0] ?? 'myRequest');

  function setListSearch(
    next: { tabType?: RfpListTab; page?: number; pageSize?: number },
    replace = true,
  ): void {
    void navigate({
      to: '/rfp-management',
      search: {
        tabType: next.tabType ?? activeTab,
        page: next.page ?? page,
        pageSize: next.pageSize ?? pageSize,
      },
      replace,
    });
  }

  function resetPage(): void {
    setListSearch({ page: 1 });
  }

  const detailSearch = { tabType: activeTab, page, pageSize };

  const apiFilters = useMemo(() => rfpFiltersToApiParams(filters), [filters]);

  const listQuery = useRfpList(
    {
      tabType: RFP_TAB_PERMISSIONS[activeTab],
      limit: pageSize,
      offset: pageToOffset(page, pageSize),
      ...apiFilters,
    },
    allowedTabs.length > 0 && !mockData,
  );

  const mockRows = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return RFP_DESIGN_LIST.items;
    return RFP_DESIGN_LIST.items.filter((row) =>
      [
        row.rfpName,
        row.rfpNumber,
        row.category,
        row.rfpType,
        row.priority,
        row.department,
        row.requesterName,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(query),
    );
  }, [search]);

  const rows: RfpListItem[] = mockData ? mockRows : (listQuery.data?.items ?? []);
  const total = mockData ? RFP_DESIGN_LIST.total : (listQuery.data?.total ?? 0);
  const isLoading = mockData ? false : listQuery.isLoading;
  const error = mockData ? null : listQuery.error;

  useEffect(() => {
    if (allowedTabs.length && (!urlTab || !allowedTabs.includes(urlTab))) {
      void navigate({
        to: '/rfp-management',
        search: { tabType: allowedTabs[0], page: 1, pageSize },
        replace: true,
      });
    }
  }, [allowedTabs, navigate, pageSize, urlTab]);

  const departments = useMemo(
    () =>
      Array.from(
        new Set(
          rows.map((row) => row.department?.trim() ?? '').filter(Boolean),
        ),
      ).sort((a, b) => a.localeCompare(b)),
    [rows],
  );

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return rows;
    return rows.filter((rfp) =>
      [
        rfp.rfpName,
        rfp.rfpNumber,
        rfp.category,
        rfp.rfpType,
        rfp.priority,
        rfp.department,
        rfp.requesterName,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(query),
    );
  }, [rows, search]);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const visibleRows = filtered;
  const filtersActive = hasActiveRfpFilters(filters);
  const activeFilterCount = countActiveRfpFilters(filters);

  useEffect(() => {
    const next = clampPageSize(pageSize, total);
    if (next !== pageSize) {
      setListSearch({ page: 1, pageSize: next });
    }
  }, [pageSize, total]);
  useEffect(() => {
    // Don't clamp while total is unknown/0 or page URL bounces to 1 mid-fetch.
    if (total <= 0) return;
    const maxPage = Math.max(1, Math.ceil(total / pageSize) || 1);
    if (page > maxPage) setListSearch({ page: maxPage });
  }, [total, page, pageSize]);

  async function startNewRfp(): Promise<void> {
    if (isStartingRfp) return;
    setIsStartingRfp(true);
    try {
      const template = (await dropDownApi.templates('rfp', 'published'))[0];
      if (!template) {
        toast.error(t('rfp:create.publishedFormNotFound'));
        return;
      }
      await navigate({
        to: '/rfp-management/new/$templateId',
        params: { templateId: template.id },
      });
    } catch {
      toast.error(t('rfp:create.formLoadFailed'));
    } finally {
      setIsStartingRfp(false);
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <Page
        width="wide"
        className="flex min-h-0 flex-1 flex-col overflow-hidden"
      >
        <PageHeader
          title={t('rfp:title')}
          description={t('rfp:description')}
          compact
          actions={
            <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
              <PermissionGate permission={PERMISSIONS.ADD_RFP_PAGE}>
                <Button
                  className="w-full cursor-pointer sm:w-auto"
                  size="sm"
                  disabled={isStartingRfp}
                  onClick={() => void startNewRfp()}
                >
                  <PlusIcon className="me-1.5 h-4 w-4" aria-hidden />
                  {isStartingRfp ? t('common:loading') : t('rfp:createRfp')}
                </Button>
              </PermissionGate>
            </div>
          }
        />
        <PageBody className="flex min-h-0 flex-1 flex-col gap-4 overflow-hidden">
          {!allowedTabs.length ? (
            <EmptyState message={t('rfp:list.noTabPermission')} />
          ) : (
            <>
              <div className="flex shrink-0 flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
                <SegmentTabs
                  items={allowedTabs.map((tab) => ({
                    id: tab,
                    label: t(`rfp:listTabs.${tab}`),
                  }))}
                  value={activeTab}
                  onChange={(tab) => {
                    setSearch('');
                    setFilters(EMPTY_RFP_FILTERS);
                    setListSearch({ tabType: tab, page: 1 }, false);
                  }}
                  aria-label={t('rfp:title')}
                  className="!mb-0 w-full min-w-0 self-center xl:w-auto"
                />
                <RfpToolbar
                  search={search}
                  filtersActive={filtersActive}
                  activeFilterCount={activeFilterCount}
                  viewMode={viewMode}
                  mockData={mockData}
                  onSearch={setSearch}
                  onToggleMock={() => setMockData((enabled) => !enabled)}
                  onClearFilters={() => {
                    setFilters(EMPTY_RFP_FILTERS);
                    resetPage();
                  }}
                  onOpenFilters={() => setFilterOpen(true)}
                  onViewMode={handleViewModeChange}
                />
              </div>

              <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
                {isLoading ? (
                  <p className="text-sm text-brand-muted">
                    {t('common:loading')}
                  </p>
                ) : null}
                {error ? (
                  <EmptyState
                    message={t('rfp:errors.loadFailed')}
                    tone="danger"
                  />
                ) : null}
                {!isLoading && !error && visibleRows.length ? (
                  viewMode === 'inbox' ? (
                    <RfpDesignPactwatch
                      rows={visibleRows}
                      onOpen={(rfpId) =>
                        void navigate({
                          to: '/rfp-management/$rfpId',
                          params: { rfpId },
                          search: detailSearch,
                        })
                      }
                    />
                  ) : (
                    <div className="min-h-0 flex-1 overflow-y-auto scrollbar-none">
                      <RfpTable
                        rows={visibleRows}
                        detailSearch={detailSearch}
                      />
                    </div>
                  )
                ) : null}
                {!isLoading && !error && !visibleRows.length ? (
                  <EmptyState
                    message={rfpListEmptyMessage(
                      t,
                      activeTab,
                      Boolean(search.trim() || filtersActive),
                    )}
                  />
                ) : null}
                {!isLoading && !error && total > 0 ? (
                  <div className="shrink-0 border-t border-brand-border bg-clm-canvas pt-1.5 sm:pt-2">
                    <ListPagination
                      page={page}
                      totalPages={totalPages}
                      total={total}
                      pageSize={pageSize}
                      pageSizeOptions={pageSizeOptionsForTotal(total)}
                      onPage={(p) => setListSearch({ page: p })}
                      onPageSizeChange={(size) => {
                        setListSearch({ page: 1, pageSize: size });
                      }}
                    />
                  </div>
                ) : null}
              </div>
            </>
          )}
        </PageBody>
      </Page>
      <RfpFilterSidebar
        open={filterOpen}
        value={filters}
        departments={departments}
        statuses={ALL_STATUSES}
        onClose={() => setFilterOpen(false)}
        onApply={(next) => {
          setFilters(next);
          resetPage();
        }}
        onClear={() => {
          setFilters(EMPTY_RFP_FILTERS);
          resetPage();
        }}
      />
    </div>
  );
}

type ToolbarProps = {
  search: string;
  filtersActive: boolean;
  activeFilterCount: number;
  viewMode: RfpListView;
  mockData: boolean;
  onSearch: (value: string) => void;
  onToggleMock: () => void;
  onClearFilters: () => void;
  onOpenFilters: () => void;
  onViewMode: (mode: RfpListView) => void;
};

function RfpToolbar(props: ToolbarProps): React.ReactElement {
  const { t } = useTranslation();
  return (
    <div className="flex w-full min-w-0 flex-nowrap items-center gap-2 xl:w-auto xl:justify-end">
      <label className="relative block min-w-0 flex-1 xl:w-64 xl:flex-none">
        <span className="sr-only">{t('rfp:list.searchPlaceholder')}</span>
        <MagnifyingGlassIcon className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-brand-ink/45" />
        <input
          type="search"
          value={props.search}
          onChange={(event) => props.onSearch(event.target.value)}
          placeholder={t('rfp:list.searchPlaceholder')}
          className={fieldSearchInputClass}
        />
        {props.search ? (
          <button
            type="button"
            className="absolute end-2 top-1/2 flex h-6 w-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md bg-red-100 text-red-400"
            aria-label={t('contracts:clearSearch')}
            onClick={() => props.onSearch('')}
          >
            <XMarkIcon className="h-3.5 w-3.5" />
          </button>
        ) : null}
      </label>
      {props.filtersActive ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-9 shrink-0 cursor-pointer"
          onClick={props.onClearFilters}
        >
          {t('rfp:filters.clear')}
        </Button>
      ) : null}
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="h-9 shrink-0 cursor-pointer"
        onClick={props.onOpenFilters}
      >
        <FunnelIcon className="me-1.5 h-4 w-4" />
        {t('rfp:filters.button')}
        {props.activeFilterCount > 0 ? (
          <span className="-ms-1 inline-flex h-5 min-w-5 items-center justify-center rounded-full border border-primary/30 bg-primary/15 px-1 text-[10px] font-semibold text-primary">
            {props.activeFilterCount}
          </span>
        ) : null}
      </Button>
      <div className="shrink-0">
        <RfpViewSwitcher
          value={props.viewMode}
          onChange={props.onViewMode}
          mockData={props.mockData}
          onToggleMock={props.onToggleMock}
        />
      </div>
    </div>
  );
}

function RfpViewSwitcher({
  value,
  onChange,
  mockData,
  onToggleMock,
}: {
  value: RfpListView;
  onChange: (mode: RfpListView) => void;
  mockData: boolean;
  onToggleMock: () => void;
}) {
  const { t } = useTranslation();
  const options = [
    {
      mode: 'inbox' as const,
      icon: InboxIcon,
      label: t('rfp:designPreview.pactwatch', { defaultValue: 'Inbox' }),
    },
    {
      mode: 'table' as const,
      icon: TableCellsIcon,
      label: t('common:viewTable', { defaultValue: 'Table' }),
    },
  ];
  return (
    <div
      className="clm-view-switcher-wrap"
      role="group"
      aria-label={t('common:viewMode', { defaultValue: 'View mode' })}
    >
      <div className="clm-view-switcher">
        {options.map(({ mode, icon: Icon, label }) => {
          const selected = value === mode;
          return (
            <button
              key={mode}
              type="button"
              className={`clm-view-switcher-btn${
                selected ? ' clm-view-switcher-btn--active' : ''
              }`}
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
      <button
        type="button"
        className={`clm-mock-toggle${mockData ? ' clm-mock-toggle--active' : ''}`}
        aria-pressed={mockData}
        title={
          mockData
            ? t('rfp:list.mockDataOff', {
                defaultValue: 'Showing mock data — switch to live records',
              })
            : t('rfp:list.mockDataOn', {
                defaultValue: 'Use mock data to check layout in both views',
              })
        }
        onClick={() => onToggleMock()}
      >
        <SparklesIcon className="h-4 w-4" aria-hidden />
        <span>
          {mockData
            ? t('rfp:list.mockDataOn', { defaultValue: 'Mock data' })
            : t('rfp:list.mockDataOff', { defaultValue: 'Live data' })}
        </span>
      </button>
    </div>
  );
}

function RfpTable({
  rows,
  detailSearch,
}: {
  rows: RfpListItem[];
  detailSearch: { tabType: RfpListTab; page: number; pageSize: number };
}): React.ReactElement {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const tdClass = 'whitespace-nowrap px-3 py-2.5';
  const tdMutedClass = `${tdClass} text-brand-ink/70`;

  return (
    <div className="clm-scroll-table max-h-full scrollbar-none rounded-xl border border-brand-border">
      <table className="min-w-[1200px] text-start text-sm">
        <thead>
          <tr>
            <th className={tdClass}>
              {t('rfp:fields.reference', { defaultValue: 'Form ID' })}
            </th>
            <th className={tdClass}>
              {t('rfp:fields.rfpName', { defaultValue: 'RFP Name' })}
            </th>
            <th className={tdClass}>
              {t('rfp:fields.rfpCategory', { defaultValue: 'RFP Category' })}
            </th>
            <th className={tdClass}>
              {t('rfp:fields.rfpType', { defaultValue: 'RFP Type' })}
            </th>
            <th className={tdClass}>
              {t('rfp:fields.priority', { defaultValue: 'Priority' })}
            </th>
            <th className={tdClass}>
              {t('rfp:fields.department', { defaultValue: 'Department' })}
            </th>
            <th className={tdClass}>
              {t('rfp:fields.submissionStartDate', {
                defaultValue: 'Submission Start Date',
              })}
            </th>
            <th className={tdClass}>
              {t('rfp:fields.submissionDeadline', {
                defaultValue: 'Submission Deadline',
              })}
            </th>
            <th className={tdClass}>
              {t('rfp:fields.status', { defaultValue: 'Status' })}
            </th>
            <th className={`${tdClass} w-12`} />
          </tr>
        </thead>
        <tbody>
          {rows.map((rfp) => {
            const rfpTitle =
              rfp.rfpName ??
              t('rfp:list.untitled', { defaultValue: 'Untitled RFP' });
            const category = translateRfpEnum(t, 'category', rfp.category);
            const rfpType = translateRfpEnum(t, 'type', rfp.rfpType);
            const priority = translateRfpEnum(t, 'priority', rfp.priority);
            const department = translateRfpEnum(
              t,
              'department',
              rfp.department,
            );

            return (
              <tr key={rfp.id}>
                <td className={`${tdClass} font-mono text-xs text-brand`}>
                  <Link
                    to="/rfp-management/$rfpId"
                    params={{ rfpId: rfp.id }}
                    search={detailSearch}
                    className="inline-block max-w-[12rem] truncate cursor-pointer hover:underline"
                    title={rfp.rfpNumber ?? undefined}
                  >
                    {rfp.rfpNumber ?? '—'}
                  </Link>
                </td>
                <td className={tdClass}>
                  <button
                    type="button"
                    className="inline-block max-w-[16rem] cursor-pointer truncate text-start font-medium text-brand-ink hover:text-brand"
                    title={rfpTitle}
                    onClick={() =>
                      void navigate({
                        to: '/rfp-management/$rfpId',
                        params: { rfpId: rfp.id },
                        search: detailSearch,
                      })
                    }
                  >
                    {rfpTitle}
                  </button>
                </td>
                <td className={tdMutedClass} title={category}>
                  <span className="inline-block max-w-[12rem] truncate">
                    {category}
                  </span>
                </td>
                <td className={tdMutedClass} title={rfpType}>
                  <span className="inline-block max-w-[12rem] truncate">
                    {rfpType}
                  </span>
                </td>
                <td className={tdMutedClass} title={priority}>
                  <span className="inline-block max-w-[8rem] truncate">
                    {priority}
                  </span>
                </td>
                <td className={tdMutedClass} title={department}>
                  <span className="inline-block max-w-[14rem] truncate">
                    {department}
                  </span>
                </td>
                <td className={tdClass}>
                  {formatAppDate(rfp.submissionStartDate)}
                </td>
                <td className={tdClass}>
                  {formatAppDate(rfp.submissionDeadline)}
                </td>
                <td className={tdClass}>
                  <RfpStatusBadge status={rfp.status} />
                </td>
                <td className={`${tdClass} text-end`}>
                  <Link
                    to="/rfp-management/$rfpId"
                    params={{ rfpId: rfp.id }}
                    search={detailSearch}
                    className={umRowLinkClass}
                    aria-label="View detail"
                  >
                    <EyeIcon className={umRowIconClass} />
                  </Link>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
