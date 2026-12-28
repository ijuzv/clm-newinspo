import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { useTranslation } from '@clm/language';
import {
  EyeIcon,
  FolderOpenIcon,
  MagnifyingGlassIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import { Page, PageBody, PageHeader } from '../../components/layout/page.js';
import { SegmentTabs } from '../../components/segment-tabs.js';
import { Card } from '../form-builder/ui/card.js';
import {
  EmptyState,
  ListPagination,
  ListViewResults,
  ListViewSwitcher,
  useClampListPage,
  useListPage,
  useListViewMode,
} from '../user-management/components/shared/entity-ui.js';
import { UmSelect } from '../user-management/components/shared/um-select.js';
import {
  umRowIconClass,
  umRowLinkClass,
} from '../user-management/components/shared/um-styles.js';
import { fieldSearchInputClass } from '../../lib/field-styles.js';
import {
  clampPageSize,
  pageSizeOptionsForTotal,
} from '../contract-management/components/filters/page-size-options.js';
import {
  CONTRACT_REPOSITORY_TAB_PERMISSIONS,
  type ContractRepositoryTabId,
  PERMISSIONS,
  usePermissions,
} from '../../lib/permissions/index.js';
import { useRepositoryList } from './api/queries.js';
import { RepositoryContractCard } from './components/repository-contract-card.js';
import { RepositoryStatusBadge } from './components/repository-status-badge.js';
import type {
  RepositoryContractListItem,
  RepositoryLifecycleStatus,
} from './lib/repository-types.js';
import { formatAppDate } from '../../lib/datetime/format-app-date.js';

function formatMoney(amount: number | null, currency: string | null) {
  if (amount == null) return '—';
  return new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency: currency || 'USD',
    maximumFractionDigits: 0,
  }).format(amount);
}

function formatDate(iso: string | null) {
  return formatAppDate(iso);
}

function useDebounced(value: string, ms = 300) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return debounced;
}

function RepositoryListRow({
  contract,
  onViewDetail,
}: {
  contract: RepositoryContractListItem;
  onViewDetail?: () => void;
}) {
  const displayStatus = contract.lifecycleStatus;
  return (
    <div
      className={`clm-entity-list-row ${onViewDetail ? 'cursor-pointer' : ''}`}
      role={onViewDetail ? 'button' : undefined}
      tabIndex={onViewDetail ? 0 : undefined}
      onClick={onViewDetail}
      onKeyDown={
        onViewDetail
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onViewDetail();
              }
            }
          : undefined
      }
    >
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="truncate font-display text-base font-semibold text-brand-ink">
            {contract.title}
          </p>
          <RepositoryStatusBadge status={displayStatus} />
        </div>
        <p className="mt-0.5 truncate text-sm text-brand-ink/55">
          {contract.reference} · {contract.vendorName}
        </p>
      </div>
      <div className="hidden shrink-0 text-end text-sm sm:block">
        <p className="tabular-nums text-brand-ink">
          {formatMoney(contract.budgetAmount, contract.budgetCurrency)}
        </p>
        <p className="text-xs text-brand-ink/55">
          {formatDate(contract.endDate)}
        </p>
      </div>
      {onViewDetail ? (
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
            onClick={onViewDetail}
          >
            <EyeIcon className={umRowIconClass} />
          </button>
        </div>
      ) : null}
    </div>
  );
}

function RepositoryTable({
  rows,
  onViewDetail,
}: {
  rows: RepositoryContractListItem[];
  onViewDetail: (c: RepositoryContractListItem) => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="clm-scroll-table max-h-full rounded-xl border border-brand-border">
      <table className="text-start text-sm">
        <thead>
          <tr>
            <th className="px-3 py-2.5">
              {t('contractRepository:fields.reference')}
            </th>
            <th className="px-3 py-2.5">
              {t('contractRepository:fields.title')}
            </th>
            <th className="px-3 py-2.5">{t('contractRepository:fields.vendor')}</th>
            <th className="px-3 py-2.5">{t('contractRepository:fields.budget')}</th>
            <th className="px-3 py-2.5">{t('contractRepository:fields.expiry')}</th>
            <th className="px-3 py-2.5">
              {t('contractRepository:fields.status')}
            </th>
            <th className="px-3 py-2.5" />
          </tr>
        </thead>
        <tbody>
          {rows.map((c) => {
            return (
              <tr key={c.id}>
                <td className="px-3 py-2.5 font-mono text-xs text-brand">
                  {c.reference}
                </td>
                <td className="px-3 py-2.5">
                  <button
                    type="button"
                    className="cursor-pointer text-start font-medium text-brand-ink hover:text-brand"
                    onClick={() => onViewDetail(c)}
                  >
                    {c.title}
                  </button>
                </td>
                <td className="px-3 py-2.5 text-brand-ink/70">{c.vendorName}</td>
                <td className="px-3 py-2.5 tabular-nums">
                  {formatMoney(c.budgetAmount, c.budgetCurrency)}
                </td>
                <td className="px-3 py-2.5">{formatDate(c.endDate)}</td>
                <td className="px-3 py-2.5">
                  <RepositoryStatusBadge status={c.lifecycleStatus} />
                </td>
                <td className="px-3 py-2.5 text-end">
                  <button
                    type="button"
                    className={umRowLinkClass}
                    aria-label={t('contracts:viewDetail', {
                      defaultValue: 'View detail',
                    })}
                    onClick={() => onViewDetail(c)}
                  >
                    <EyeIcon className={umRowIconClass} />
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function ContractManagementPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { can } = usePermissions();
  const invited =
    can(PERMISSIONS.VIEW_PROPOSAL_VENDOR_LIST) &&
    !can(PERMISSIONS.VIEW_PROPOSAL_INTERNAL_INSIGHTS);

  const allowedTabs = useMemo(
    () =>
      (
        Object.keys(
          CONTRACT_REPOSITORY_TAB_PERMISSIONS,
        ) as ContractRepositoryTabId[]
      ).filter((id) => can(CONTRACT_REPOSITORY_TAB_PERMISSIONS[id])),
    [can],
  );

  const { tabType: urlTab } = useSearch({ strict: false }) as {
    tabType?: ContractRepositoryTabId;
  };
  const activeTab: ContractRepositoryTabId =
    urlTab && allowedTabs.includes(urlTab)
      ? urlTab
      : (allowedTabs[0] ?? 'myContracts');

  function setListTab(id: ContractRepositoryTabId) {
    void navigate({
      to: '/contract-repository',
      search: { tabType: id },
      replace: true,
    });
  }

  useEffect(() => {
    if (allowedTabs.length === 0 || invited) return;
    if (!urlTab || !allowedTabs.includes(urlTab)) {
      void navigate({
        to: '/contract-repository',
        search: { tabType: allowedTabs[0] },
        replace: true,
      });
    }
  }, [allowedTabs, invited, navigate, urlTab]);

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounced(search);
  const [statusFilter, setStatusFilter] = useState('');
  const [viewMode, setViewMode] = useListViewMode();
  const [pageSize, setPageSize] = useState(10);
  const { page, setPage, resetPage, clampPage } = useListPage();

  const tabType = allowedTabs.includes(activeTab)
    ? CONTRACT_REPOSITORY_TAB_PERMISSIONS[activeTab]
    : undefined;

  const { data, isLoading, error } = useRepositoryList({
    search: debouncedSearch || undefined,
    status: statusFilter || undefined,
    tabType: invited ? undefined : tabType,
    invited: invited || undefined,
    page,
    pageSize,
  });

  const rows = data?.items ?? [];
  const total = data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  const scopeTabs = useMemo(
    () =>
      allowedTabs.map((id) => ({
        id,
        label: t(`contractRepository:tabs.${id}`),
      })),
    [allowedTabs, t],
  );

  const statusOptions = useMemo(
    () => [
      { id: '', label: t('contractRepository:list.filterAll') },
      ...(
        [
          'active',
          'upcoming',
          'expired',
          'suspended',
          'renewal',
          'amended',
        ] as RepositoryLifecycleStatus[]
      ).map((s) => ({
        id: s,
        label: t(`contractRepository:status.${s}`, { defaultValue: s }),
      })),
    ],
    [t],
  );

  useEffect(() => {
    const next = clampPageSize(pageSize, total);
    if (next !== pageSize) {
      setPageSize(next);
      resetPage();
    }
  }, [pageSize, resetPage, total]);

  useEffect(
    () => resetPage(),
    [activeTab, statusFilter, debouncedSearch, resetPage],
  );
  useClampListPage(totalPages, clampPage);

  function viewDetail(c: RepositoryContractListItem) {
    void navigate({
      to: '/contract-repository/$submissionId',
      params: { submissionId: c.id },
      search: {
        tabType: undefined,
        from: invited ? undefined : activeTab,
      },
    });
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <Page
        width="wide"
        className="flex min-h-0 flex-1 flex-col overflow-hidden"
      >
        <PageHeader
          title={t('contractRepository:title')}
          description={t('contractRepository:description')}
          icon={FolderOpenIcon}
        />

        <PageBody className="flex min-h-0 flex-1 flex-col gap-4 overflow-hidden">
          <div className="flex shrink-0 flex-col gap-3 xl:flex-row xl:items-center xl:justify-between xl:gap-3">
            {!invited && scopeTabs.length > 0 ? (
              <SegmentTabs
                items={[...scopeTabs]}
                value={activeTab}
                onChange={setListTab}
                aria-label={t('contractRepository:title')}
                className="mb-0 w-full max-w-full xl:w-auto"
              />
            ) : null}

            <div className="flex w-full min-w-0 flex-col gap-2 sm:flex-row sm:items-center sm:gap-2 xl:w-auto">
              <UmSelect
                filter
                value={statusFilter}
                onChange={setStatusFilter}
                options={statusOptions}
                placeholder={t('contractRepository:list.filterAll')}
                aria-label={t('contractRepository:list.filterAll')}
                className="w-full sm:w-44 sm:shrink-0"
              />
              <label className="relative block min-w-0 w-full flex-1 sm:min-w-[12rem]">
                <span className="sr-only">
                  {t('contractRepository:list.searchPlaceholder')}
                </span>
                <MagnifyingGlassIcon
                  className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-brand-ink/45"
                  aria-hidden
                />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t('contractRepository:list.searchPlaceholder')}
                  className={`${fieldSearchInputClass} rounded-lg`}
                />
                {search.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    className="absolute end-2 top-1/2 flex h-6 w-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md bg-red-100 text-red-400"
                    aria-label={t('contracts:clearSearch', {
                      defaultValue: 'Clear search',
                    })}
                  >
                    <XMarkIcon className="h-3.5 w-3.5" aria-hidden />
                  </button>
                ) : null}
              </label>
              <div className="flex shrink-0 justify-end">
                <ListViewSwitcher value={viewMode} onChange={setViewMode} />
              </div>
            </div>
          </div>

          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            <div className="min-h-0 flex-1 overflow-y-auto scrollbar-none">
              {isLoading ? (
                <p className="text-sm text-brand-muted">{t('common:loading')}</p>
              ) : null}

              {error ? (
                <Card className="border-dashed border-brand-border shadow-none">
                  <p className="clm-card-pad text-center text-sm text-brand-muted">
                    {t('contractRepository:errors.loadFailed')}
                  </p>
                </Card>
              ) : null}

              {!isLoading && !error && rows.length > 0 ? (
                <ListViewResults
                  mode={viewMode}
                  cards={
                    <section className="grid grid-cols-1 gap-3">
                      {rows.map((c) => (
                        <RepositoryContractCard
                          key={c.id}
                          contract={c}
                          onViewDetail={() => viewDetail(c)}
                        />
                      ))}
                    </section>
                  }
                  list={
                    <div className="clm-entity-list">
                      {rows.map((c) => (
                        <RepositoryListRow
                          key={c.id}
                          contract={c}
                          onViewDetail={() => viewDetail(c)}
                        />
                      ))}
                    </div>
                  }
                  table={
                    <RepositoryTable rows={rows} onViewDetail={viewDetail} />
                  }
                />
              ) : null}

              {!isLoading && !error && rows.length === 0 ? (
                <EmptyState
                  message={
                    debouncedSearch || statusFilter
                      ? t('contractRepository:list.noMatches')
                      : t('contractRepository:empty')
                  }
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
                  onPage={setPage}
                  onPageSizeChange={(size) => {
                    setPageSize(size);
                    resetPage();
                  }}
                />
              </div>
            ) : null}
          </div>
        </PageBody>
      </Page>
    </div>
  );
}
