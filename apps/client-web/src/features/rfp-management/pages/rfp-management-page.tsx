import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearch } from '@tanstack/react-router';
import { useTranslation } from '@clm/language';
import { RFP_STATUS } from '@clm/workflow';
import {
  ChevronDownIcon,
  ChevronUpIcon,
  ClipboardDocumentListIcon,
  EyeIcon,
  FunnelIcon,
  MagnifyingGlassIcon,
  PlusIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import {
  ListEntityFieldCell,
  listEntityCardShell,
  listEntityExtraGrid4,
  listEntityPrimaryGrid4,
} from '../../../components/list-entity-card.js';
import { Page, PageBody, PageHeader } from '../../../components/layout/page.js';
import { EmptyState } from '../../../components/empty-state.js';
import { SegmentTabs } from '../../../components/segment-tabs.js';
import { dropDownApi } from '../../form-builder/api/drop-down-api.js';
import { toast } from '../../form-builder/lib/toast.js';
import { Button } from '../../form-builder/ui/button.js';
import { Card } from '../../form-builder/ui/card.js';
import {
  PermissionGate,
  PERMISSIONS,
  RFP_TAB_PERMISSIONS,
  usePermissions,
} from '../../../lib/permissions/index.js';
import { fieldSearchInputClass } from '../../../lib/field-styles.js';
import {
  ListPagination,
  ListViewResults,
  ListViewSwitcher,
  useListViewMode,
  type ListViewMode,
} from '../../user-management/components/shared/entity-ui.js';
import {
  umRowIconClass,
  umRowLinkClass,
} from '../../user-management/components/shared/um-styles.js';
import {
  clampPageSize,
  pageSizeOptionsForTotal,
} from '../../contract-management/components/filters/page-size-options.js';
import { useRfpList } from '../api/queries.js';
import { RfpStatusBadge } from '../components/rfp-badges.js';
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
import { RfpDesignStudio } from '../components/design-preview/rfp-design-studio.js';
import type { RfpDesignId } from '../lib/rfp-design-mock.js';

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
  const { tabType: urlTab, page: urlPage, pageSize: urlPageSize } = useSearch({
    from: '/protected/rfp-management',
  });
  const { can } = usePermissions();
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState<RfpListFilters>(EMPTY_RFP_FILTERS);
  const [filterOpen, setFilterOpen] = useState(false);
  const page = urlPage ?? 1;
  const pageSize = urlPageSize ?? 10;
  const [isStartingRfp, setIsStartingRfp] = useState(false);
  const [viewMode, setViewMode] = useListViewMode();
  const [design, setDesign] = useState<RfpDesignId>('pactwatch');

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
    allowedTabs.length > 0,
  );

  const rows: RfpListItem[] = listQuery.data?.items ?? [];
  const total = listQuery.data?.total ?? 0;
  const isLoading = listQuery.isLoading;
  const error = listQuery.error;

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
          icon={ClipboardDocumentListIcon}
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
          <RfpDesignStudio design={design} onDesign={setDesign} />
          {design !== 'live' ? null : !allowedTabs.length ? (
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
                  onSearch={setSearch}
                  onClearFilters={() => {
                    setFilters(EMPTY_RFP_FILTERS);
                    resetPage();
                  }}
                  onOpenFilters={() => setFilterOpen(true)}
                  onViewMode={setViewMode}
                />
              </div>

              <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
                <div className="min-h-0 flex-1 overflow-y-auto scrollbar-none">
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
                    <ListViewResults
                      mode={viewMode}
                      cards={
                        <section className="grid grid-cols-1 gap-3">
                          {visibleRows.map((rfp) => (
                            <RfpListCard
                              key={rfp.id}
                              rfp={rfp}
                              detailSearch={detailSearch}
                            />
                          ))}
                        </section>
                      }
                      list={<RfpRows rows={visibleRows} detailSearch={detailSearch} />}
                      table={<RfpTable rows={visibleRows} detailSearch={detailSearch} />}
                    />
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
                </div>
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
  viewMode: ListViewMode;
  onSearch: (value: string) => void;
  onClearFilters: () => void;
  onOpenFilters: () => void;
  onViewMode: (mode: ListViewMode) => void;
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
        <ListViewSwitcher value={props.viewMode} onChange={props.onViewMode} />
      </div>
    </div>
  );
}

function rfpStatusRail(status: string): string {
  switch (status) {
    case RFP_STATUS.PUBLISHED:
    case RFP_STATUS.OPEN:
      return 'border-l-sky-500';
    case RFP_STATUS.AWARDED:
      return 'border-l-emerald-500';
    case 'pending approval':
    case RFP_STATUS.PENDING_APPROVAL:
      return 'border-l-yellow-400';
    case 'under evaluation':
    case RFP_STATUS.UNDER_EVALUATION:
      return 'border-l-violet-500';
    case 'refer back':
    case RFP_STATUS.REFER_BACK:
      return 'border-l-amber-500';
    case RFP_STATUS.REJECTED:
    case RFP_STATUS.CANCELLED:
      return 'border-l-red-500';
    default:
      return 'border-l-gray-500';
  }
}

function RfpRows({
  rows,
  detailSearch,
}: {
  rows: RfpListItem[];
  detailSearch: { tabType: RfpListTab; page: number; pageSize: number };
}): React.ReactElement {
  const navigate = useNavigate();
  const { t } = useTranslation();
  return (
    <div className="clm-entity-list">
      {rows.map((rfp) => {
        const goDetail = () =>
          void navigate({
            to: '/rfp-management/$rfpId',
            params: { rfpId: rfp.id },
            search: detailSearch,
          });
        return (
          <div
            key={rfp.id}
            className="clm-entity-list-row cursor-pointer"
            role="button"
            tabIndex={0}
            onClick={goDetail}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                goDetail();
              }
            }}
          >
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="truncate font-display text-base font-semibold text-brand-ink">
                  {rfp.rfpName ??
                    t('rfp:list.untitled', { defaultValue: 'Untitled RFP' })}
                </p>
                <RfpStatusBadge status={rfp.status} />
              </div>
              <p className="mt-0.5 truncate text-sm text-brand-ink/55">
                {[rfp.rfpNumber, translateRfpEnum(t, 'category', rfp.category)]
                  .filter((part) => part && part !== '—')
                  .join(' · ')}
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1">
                {rfp.department ? (
                  <span className="clm-entity-list-meta" title={rfp.department}>
                    {rfp.department}
                  </span>
                ) : null}
                {rfp.priority ? (
                  <span
                    className="clm-entity-list-meta"
                    title={translateRfpEnum(t, 'priority', rfp.priority)}
                  >
                    {translateRfpEnum(t, 'priority', rfp.priority)}
                  </span>
                ) : null}
              </div>
            </div>
            <div
              className="clm-entity-list-actions"
              onClick={(e) => e.stopPropagation()}
              onKeyDown={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                className={umRowLinkClass}
                aria-label="View detail"
                title="View detail"
                onClick={goDetail}
              >
                <EyeIcon className={umRowIconClass} />
              </button>
            </div>
          </div>
        );
      })}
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

function RfpListCard({
  rfp,
  detailSearch,
}: {
  rfp: RfpListItem;
  detailSearch: { tabType: RfpListTab; page: number; pageSize: number };
}): React.ReactElement {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [expanded, setExpanded] = useState(false);

  const rail = rfpStatusRail(rfp.status);
  const expandLabel = expanded
    ? t('contracts:viewLess', { defaultValue: 'View Less' })
    : t('contracts:viewMore', { defaultValue: 'View More' });
  const detailLabel = t('contracts:viewDetail', {
    defaultValue: 'View detail',
  });
  const extraFields = [
    {
      key: 'department',
      label: t('rfp:fields.department', { defaultValue: 'Department' }),
      value: translateRfpEnum(t, 'department', rfp.department),
    },
    {
      key: 'submissionStartDate',
      label: t('rfp:fields.submissionStartDate', {
        defaultValue: 'Submission Start Date',
      }),
      value: formatAppDate(rfp.submissionStartDate),
    },
    {
      key: 'submissionDeadline',
      label: t('rfp:fields.submissionDeadline', {
        defaultValue: 'Submission Deadline',
      }),
      value: formatAppDate(rfp.submissionDeadline),
    },
    {
      key: 'requestor',
      label: t('rfp:fields.requestor', { defaultValue: 'Requestor' }),
      value: rfp.requesterName || '—',
    },
    {
      key: 'invited',
      label: t('rfp:fields.invited', { defaultValue: 'Vendors' }),
      value: String(rfp.invitedVendorCount),
    },
  ];
  const hasExtra = extraFields.length > 0;

  const goDetail = () =>
    void navigate({
      to: '/rfp-management/$rfpId',
      params: { rfpId: rfp.id },
      search: detailSearch,
    });

  return (
    <Card className={`${listEntityCardShell} ${rail}`}>
      <div className="flex h-full min-h-0 flex-col">
        <div
          className="flex min-h-0 flex-1 cursor-pointer flex-col gap-2 p-3 pb-2 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40 sm:px-4 sm:pt-3 [&_*]:cursor-pointer"
          role="link"
          tabIndex={0}
          aria-label={detailLabel}
          onClick={goDetail}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              goDetail();
            }
          }}
        >
          <div className="flex shrink-0 flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <p
                className="min-w-0 truncate font-mono text-xs text-brand-muted"
                title={rfp.rfpNumber ?? undefined}
              >
                {rfp.rfpNumber ?? '—'}
              </p>
              <RfpStatusBadge status={rfp.status} />
            </div>
          </div>

          <div className="min-h-0 flex-1">
            <div className={listEntityPrimaryGrid4}>
              <ListEntityFieldCell
                label={t('rfp:fields.rfpName', { defaultValue: 'RFP Name' })}
                value={
                  rfp.rfpName ||
                  t('rfp:list.untitled', { defaultValue: 'Untitled RFP' })
                }
              />
              <ListEntityFieldCell
                label={t('rfp:fields.rfpCategory', {
                  defaultValue: 'RFP Category',
                })}
                value={translateRfpEnum(t, 'category', rfp.category)}
              />
              <ListEntityFieldCell
                label={t('rfp:fields.rfpType', { defaultValue: 'RFP Type' })}
                value={translateRfpEnum(t, 'type', rfp.rfpType)}
              />
              <ListEntityFieldCell
                label={t('rfp:fields.priority', { defaultValue: 'Priority' })}
                value={translateRfpEnum(t, 'priority', rfp.priority)}
              />
            </div>

            {expanded && hasExtra ? (
              <div className="mt-2 max-h-40 min-h-0 shrink-0 overflow-y-auto border-t border-brand-border pt-2">
                <div className={listEntityExtraGrid4}>
                  {extraFields.map((field) => (
                    <ListEntityFieldCell
                      key={field.key}
                      label={field.label}
                      value={field.value}
                    />
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        </div>

        <div className="mt-auto flex shrink-0 gap-2 border-t border-brand-border px-3 py-2 sm:h-10 sm:flex-row sm:items-center sm:justify-between sm:gap-2 sm:px-4 sm:py-0">
          <p className="flex min-w-0 flex-col gap-0.5 text-xs text-brand-muted sm:flex-row sm:items-center sm:gap-3">
            <span className="truncate">
              {t('contracts:createdAt', { defaultValue: 'Created At' })}:{' '}
              {formatAppDate(rfp.createdAt)}
            </span>
            <span
              className="hidden h-3 w-px shrink-0 bg-brand-border sm:block"
              aria-hidden
            />
            <span className="truncate">
              {t('contracts:createdBy', { defaultValue: 'Created By' })}:{' '}
              {rfp.requesterName || '—'}
            </span>
          </p>
          <div className="flex h-8 shrink-0 items-center justify-end gap-1.5">
            {hasExtra ? (
              <button
                type="button"
                aria-label={expandLabel}
                title={expandLabel}
                aria-expanded={expanded}
                className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-brand-border bg-brand-hover text-brand-ink/80 transition hover:bg-brand-hover"
                onClick={(e) => {
                  e.stopPropagation();
                  setExpanded((v) => !v);
                }}
              >
                {expanded ? (
                  <ChevronUpIcon className="h-4 w-4" aria-hidden />
                ) : (
                  <ChevronDownIcon className="h-4 w-4" aria-hidden />
                )}
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </Card>
  );
}
