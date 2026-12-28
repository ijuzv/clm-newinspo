import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from '@clm/language';
import { FORM_SUBMISSION_STATUS } from '@clm/workflow';
import {
  DocumentTextIcon,
  EyeIcon,
  FunnelIcon,
  MagnifyingGlassIcon,
  PencilSquareIcon,
  PlusIcon,
  ArrowUpTrayIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import { Page, PageBody, PageHeader } from '../../../components/layout/page.js';
import { EmptyState } from '../../../components/empty-state.js';
import { SegmentTabs } from '../../../components/segment-tabs.js';
import { dropDownApi } from '../../form-builder/api/drop-down-api.js';
import type { ListFormSubmissionItem } from '../../form-builder/api/form-submissions-api.js';
import {
  formSubmissionKeys,
  useDepartmentsDropdown,
  useFormSubmissionsList,
  useFormTypesDropdown,
  useTemplatesDropdown,
  useVendorsDropdown,
} from '../../form-builder/api/queries.js';
import {
  CONTRACT_LIST_TAB_TYPES,
  type ContractListTabType,
} from '../../../lib/common/constants.js';
import {
  CONTRACT_ACTION_PERMISSIONS,
  CONTRACT_TAB_PERMISSIONS,
  PermissionGate,
  usePermissions,
} from '../../../lib/permissions/index.js';
import { toast } from '../../form-builder/lib/toast.js';
import { Badge } from '../../form-builder/ui/badge.js';
import { Button } from '../../form-builder/ui/button.js';
import {
  ListPagination,
  ListViewResults,
  ListViewSwitcher,
  useListViewMode,
} from '../../user-management/components/shared/entity-ui.js';
import {
  umRowIconClass,
  umRowLinkClass,
} from '../../user-management/components/shared/um-styles.js';
import { fieldSearchInputClass } from '../../../lib/field-styles.js';
import {
  EMPTY_CONTRACT_FILTERS,
  contractFiltersToApiParams,
  countActiveContractFilters,
  hasActiveContractFilters,
  type ContractListFilters,
} from '../components/filters/contract-list-filters.js';
import { ContractFilterSidebar } from '../components/filters/contract-filter-sidebar.js';
import {
  clampPageSize,
  pageSizeOptionsForTotal,
} from '../components/filters/page-size-options.js';
import { formDetailKeys } from '../use-form-submission.js';
import { workflowStatusTone } from '../lib/contract-status.js';
import { SubmissionListCard } from '../components/submission-list-card.js';
import { contractSubmissionCode } from '../lib/contract-list-display.js';

const TABS = CONTRACT_LIST_TAB_TYPES;

type TabId = ContractListTabType;

function pageToOffset(page: number, pageSize: number): number {
  return (page - 1) * pageSize + 1;
}

function contractTitle(item: ListFormSubmissionItem): string {
  return (
    item.contractName?.trim() ||
    item.formTemplateTitle?.trim() ||
    item.formTypeName?.trim() ||
    item.submissionId
  );
}

function ContractStatusPill({ status }: { status: string }) {
  const { t } = useTranslation();
  const tone = workflowStatusTone(status);
  return (
    <Badge
      variant="tone"
      className={`inline-flex shrink-0 items-center capitalize ${tone.badge}`}
    >
      {t(`contracts:${status}`, { defaultValue: status })}
    </Badge>
  );
}

function ContractListRow({
  item,
  onViewDetail,
  onEdit,
}: {
  item: ListFormSubmissionItem;
  onViewDetail?: () => void;
  onEdit?: () => void;
}) {
  const { t } = useTranslation();
  const title = contractTitle(item);
  const code = contractSubmissionCode(item);
  const subtitle = [code !== '—' ? code : null, item.vendorName?.trim()]
    .filter(Boolean)
    .join(' · ');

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
            {title}
          </p>
          <ContractStatusPill status={item.submissionStatus} />
        </div>
        <p className="mt-0.5 truncate text-sm text-brand-ink/55">{subtitle}</p>
        <div className="mt-1.5 flex flex-wrap gap-1">
          {item.departmentName ? (
            <span className="clm-entity-list-meta" title={item.departmentName}>
              {item.departmentName}
            </span>
          ) : null}
          {item.roleName?.trim() ? (
            <span className="clm-entity-list-meta" title={item.roleName}>
              {item.roleName}
            </span>
          ) : null}
        </div>
      </div>
      <div
        className="clm-entity-list-actions"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.stopPropagation()}
      >
        {onViewDetail ? (
          <button
            type="button"
            className={umRowLinkClass}
            aria-label={t('contracts:viewDetail', {
              defaultValue: 'View detail',
            })}
            title={t('contracts:viewDetail', { defaultValue: 'View detail' })}
            onClick={onViewDetail}
          >
            <EyeIcon className={umRowIconClass} />
          </button>
        ) : null}
        {onEdit ? (
          <button
            type="button"
            className={umRowLinkClass}
            aria-label={t('contracts:editDraft', {
              defaultValue: 'Edit draft',
            })}
            title={t('contracts:editDraft', { defaultValue: 'Edit draft' })}
            onClick={onEdit}
          >
            <PencilSquareIcon className={umRowIconClass} />
          </button>
        ) : null}
      </div>
    </div>
  );
}

function ContractTable({
  rows,
  canViewDetail,
  canEditDraft,
  onViewDetail,
  onEdit,
}: {
  rows: ListFormSubmissionItem[];
  canViewDetail: boolean;
  canEditDraft: (item: ListFormSubmissionItem) => boolean;
  onViewDetail: (item: ListFormSubmissionItem) => void;
  onEdit: (item: ListFormSubmissionItem) => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="clm-scroll-table h-full min-h-0 flex-1 rounded-xl border border-brand-border">
      <table className="text-start text-sm">
        <thead>
          <tr>
            <th className="px-3 py-2.5">
              {t('contracts:contractCode', { defaultValue: 'Contract code' })}
            </th>
            <th className="px-3 py-2.5">
              {t('contracts:contractName', { defaultValue: 'Contract name' })}
            </th>
            <th className="px-3 py-2.5">{t('contracts:vendor')}</th>
            <th className="px-3 py-2.5">{t('contracts:department')}</th>
            <th className="px-3 py-2.5">
              {t('contracts:fields.status', { defaultValue: 'Status' })}
            </th>
            <th className="px-3 py-2.5" />
          </tr>
        </thead>
        <tbody>
          {rows.map((item) => (
            <tr key={item.submissionId}>
              <td className="px-3 py-2.5 font-mono text-xs text-brand">
                {contractSubmissionCode(item)}
              </td>
              <td className="px-3 py-2.5 font-medium text-brand-ink">
                {canViewDetail ? (
                  <button
                    type="button"
                    className="cursor-pointer text-start hover:text-brand"
                    onClick={() => onViewDetail(item)}
                  >
                    {contractTitle(item)}
                  </button>
                ) : (
                  contractTitle(item)
                )}
              </td>
              <td className="px-3 py-2.5 text-brand-ink/70">
                {item.vendorName?.trim() || '—'}
              </td>
              <td className="px-3 py-2.5 text-brand-ink/70">
                {item.departmentName?.trim() || '—'}
              </td>
              <td className="px-3 py-2.5">
                <ContractStatusPill status={item.submissionStatus} />
              </td>
              <td className="px-3 py-2.5 text-end">
                <div className="inline-flex items-center gap-1">
                  {canViewDetail ? (
                    <button
                      type="button"
                      className={umRowLinkClass}
                      aria-label={t('contracts:viewDetail', {
                        defaultValue: 'View detail',
                      })}
                      onClick={() => onViewDetail(item)}
                    >
                      <EyeIcon className={umRowIconClass} />
                    </button>
                  ) : null}
                  {canEditDraft(item) ? (
                    <button
                      type="button"
                      className={umRowLinkClass}
                      aria-label={t('contracts:editDraft', {
                        defaultValue: 'Edit draft',
                      })}
                      onClick={() => onEdit(item)}
                    >
                      <PencilSquareIcon className={umRowIconClass} />
                    </button>
                  ) : null}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function contractListEmptyMessage(
  t: (key: string, opts?: { defaultValue?: string }) => string,
  tab: TabId,
  filtered: boolean,
): string {
  if (filtered) {
    return t('contracts:emptyFilter');
  }
  return t(`contracts:emptyTab.${tab}`, {
    defaultValue: t('contracts:emptyDefault'),
  });
}

export function ContractManagementPage(): React.ReactElement {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const {
    tabType: urlTab,
    page: urlPage,
    pageSize: urlPageSize,
  } = useSearch({ from: '/protected/contracts' });
  const { can } = usePermissions();
  const [search, setSearch] = useState('');
  const page = urlPage ?? 1;
  const pageSize = urlPageSize ?? 10;
  const [viewMode, setViewMode] = useListViewMode();
  const [filters, setFilters] = useState<ContractListFilters>(
    EMPTY_CONTRACT_FILTERS,
  );
  const [filterOpen, setFilterOpen] = useState(false);
  const [isStartingContract, setIsStartingContract] = useState(false);

  const allowedTabs = useMemo(
    () => TABS.filter((id) => can(CONTRACT_TAB_PERMISSIONS[id])),
    [can],
  );

  const activeTab: TabId =
    urlTab && allowedTabs.includes(urlTab)
      ? urlTab
      : (allowedTabs[0] ?? TABS[0]);

  function setListSearch(
    next: { tabType?: TabId; page?: number; pageSize?: number },
    replace = true,
  ): void {
    void navigate({
      to: '/contracts',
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

  useEffect(() => {
    if (allowedTabs.length === 0) return;
    if (!urlTab || !allowedTabs.includes(urlTab)) {
      void navigate({
        to: '/contracts',
        search: {
          tabType: allowedTabs[0],
          page: 1,
          pageSize,
        },
        replace: true,
      });
    }
  }, [allowedTabs, navigate, pageSize, urlTab]);

  const selectTab = (id: TabId) => {
    setSearch('');
    void Promise.all([
      queryClient.invalidateQueries({
        queryKey: formSubmissionKeys.all,
        refetchType: 'all',
      }),
      queryClient.invalidateQueries({
        queryKey: formDetailKeys.all,
        refetchType: 'all',
      }),
    ]);
    setListSearch({ tabType: id, page: 1 }, false);
  };

  const { data: formTypes, isLoading: areFormTypesLoading } =
    useFormTypesDropdown();
  const { data: publishedTemplates, isLoading: areTemplatesLoading } =
    useTemplatesDropdown('contract');
  const hasPublishedTemplate = (publishedTemplates?.length ?? 0) > 0;
  const departmentsQuery = useDepartmentsDropdown();
  const vendorsQuery = useVendorsDropdown();

  const departmentOptions = useMemo(
    () =>
      (departmentsQuery.data ?? []).map((d) => ({
        id: d.id,
        label: d.label,
      })),
    [departmentsQuery.data],
  );
  const vendorOptions = useMemo(
    () =>
      (vendorsQuery.data ?? []).map((v) => ({
        id: v.id,
        label: v.label,
        verified: v.verified,
      })),
    [vendorsQuery.data],
  );

  const apiFilters = useMemo(
    () =>
      contractFiltersToApiParams(filters, {
        departments: departmentOptions,
        vendors: vendorOptions,
      }),
    [filters, departmentOptions, vendorOptions],
  );

  const filtersActive = hasActiveContractFilters(filters);
  const activeFilterCount = countActiveContractFilters(filters);

  const submissionsQuery = useFormSubmissionsList(
    {
      // API expects permission component codes; URL keeps friendly slugs.
      tabType: CONTRACT_TAB_PERMISSIONS[activeTab],
      limit: pageSize,
      offset: pageToOffset(page, pageSize),
      ...apiFilters,
    },
    allowedTabs.length > 0,
  );

  const total = submissionsQuery.data?.total ?? 0;
  const pageSizeOptions = pageSizeOptionsForTotal(total);

  useEffect(() => {
    const next = clampPageSize(pageSize, total);
    if (next !== pageSize) {
      setListSearch({ page: 1, pageSize: next });
    }
  }, [total, pageSize]);

  useEffect(() => {
    // ponytail: while a page fetch has no data yet, total is 0 — do not clamp
    // or we'd bounce the URL back to page 1 (pagination "glitch").
    if (total <= 0) return;
    const maxPage = Math.max(1, Math.ceil(total / pageSize) || 1);
    if (page > maxPage) setListSearch({ page: maxPage });
  }, [total, page, pageSize]);

  const submissions = submissionsQuery.data?.items ?? [];
  const totalPages = Math.max(1, Math.ceil(total / pageSize) || 1);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return submissions;

    return submissions.filter((item) => {
      const haystack = [
        item.formSubmissionsCode,
        item.contractName,
        item.formTemplateTitle,
        item.submissionId,
        item.submissionStatus,
        item.vendorName,
        item.vendorCode,
        item.departmentName,
        item.departmentCode,
        item.budgetValue,
        item.budgetCurrency,
        item.contractStartDate,
        item.contractEndDate,
        item.formSubmittedBy,
        ...item.formFields.flatMap((field) => [
          field.fieldName,
          field.fieldValue,
        ]),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      return haystack.includes(query);
    });
  }, [submissions, search]);

  const contractFormType =
    formTypes?.find((formType) => formType.value === 'contract')?.value ??
    'contract';

  async function startNewContract() {
    setIsStartingContract(true);
    try {
      const templates = await dropDownApi.templates(
        contractFormType,
        'published',
      );
      const template = templates[0];

      if (!template) {
        toast.error(t('contracts:noPublishedContractForm'));
        return;
      }

      await navigate({
        to: '/contracts/new/$templateId',
        params: { templateId: template.id },
      });
    } catch {
      toast.error(t('contracts:formLoadFailed'));
    } finally {
      setIsStartingContract(false);
    }
  }

  function canEditDraft(item: ListFormSubmissionItem): boolean {
    return (
      (item.submissionStatus === FORM_SUBMISSION_STATUS.DRAFT ||
        item.submissionStatus === FORM_SUBMISSION_STATUS.REFERBACK) &&
      can(CONTRACT_ACTION_PERMISSIONS.add)
    );
  }

  function viewDetail(item: ListFormSubmissionItem) {
    void navigate({
      to: '/contracts/$submissionId',
      params: { submissionId: item.submissionId },
      search: { tabType: activeTab, page, pageSize },
    });
  }

  function editDraft(item: ListFormSubmissionItem) {
    void navigate({
      to: '/contracts/$submissionId/edit',
      params: { submissionId: item.submissionId },
    });
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <Page
        width="wide"
        className="flex min-h-0 flex-1 flex-col overflow-hidden"
      >
        <PageHeader
          title={t('contracts:listTitle')}
          description={t('contracts:listDescription')}
          icon={DocumentTextIcon}
          actions={
            <PermissionGate permission={CONTRACT_ACTION_PERMISSIONS.add}>
              <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
                <span
                  title={
                    !areTemplatesLoading && !hasPublishedTemplate
                      ? t('contracts:import.noTemplate')
                      : undefined
                  }
                >
                  <Button
                    className="cursor-pointer w-full sm:w-auto"
                    variant="secondary"
                    size="sm"
                    disabled={
                      areFormTypesLoading ||
                      areTemplatesLoading ||
                      !hasPublishedTemplate
                    }
                    onClick={() => void navigate({ to: '/contracts/import' })}
                  >
                    <ArrowUpTrayIcon className="me-1.5 h-4 w-4" aria-hidden />
                    {t('contracts:import.button')}
                  </Button>
                </span>
                <Button
                  className="cursor-pointer w-full sm:w-auto"
                  variant="default"
                  size="sm"
                  disabled={areFormTypesLoading || isStartingContract}
                  onClick={() => void startNewContract()}
                >
                  <PlusIcon className="me-1.5 h-4 w-4" aria-hidden />
                  {isStartingContract
                    ? t('contracts:loadingFormTypes')
                    : t('contracts:newContract')}
                </Button>
              </div>
            </PermissionGate>
          }
        />

        <PageBody className="flex min-h-0 flex-1 flex-col gap-4 overflow-hidden">
          {allowedTabs.length === 0 ? (
            <EmptyState
              message={t('contracts:noTabPermission', {
                defaultValue: 'You do not have permission to view contract tabs.',
              })}
            />
          ) : null}

          {allowedTabs.length > 0 ? (
            <>
              <div className="flex min-w-0 shrink-0 flex-col gap-2 2xl:flex-row 2xl:items-center 2xl:justify-between 2xl:gap-3">
                <SegmentTabs
                  items={allowedTabs.map((id) => ({
                    id,
                    label: t(`contracts:tabs.${id}`),
                  }))}
                  className="min-w-0"
                  value={activeTab}
                  onChange={selectTab}
                  aria-label={t('contracts:title')}
                />

                <div className="flex w-full min-w-0 shrink-0 flex-col gap-2 sm:flex-row sm:items-center sm:justify-between 2xl:w-auto 2xl:justify-start">
                  <label className="relative block w-full min-w-0 sm:w-96 sm:flex-none 2xl:w-56">
                    <span className="sr-only">
                      {t('contracts:searchByFormOrCounterParty')}
                    </span>
                    <MagnifyingGlassIcon
                      className="pointer-events-none absolute inset-y-0 start-3 my-auto h-4 w-4 text-brand-ink/45"
                      aria-hidden
                    />
                    <input
                      type="search"
                      value={search}
                      onChange={(event) => {
                        setSearch(event.target.value);
                        resetPage();
                      }}
                      placeholder={t('contracts:searchByFormOrCounterParty')}
                      className={`${fieldSearchInputClass} placeholder:text-[10px] sm:placeholder:text-sm`}
                    />
                    {search.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setSearch('');
                          resetPage();
                        }}
                        className="absolute inset-y-0 end-2 my-auto flex h-6 w-6 cursor-pointer items-center justify-center rounded-md bg-red-100 text-red-400"
                        aria-label={t('contracts:clearSearch')}
                      >
                        <XMarkIcon className="h-3.5 w-3.5" aria-hidden />
                      </button>
                    )}
                  </label>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    {filtersActive ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-9 cursor-pointer"
                        onClick={() => {
                          setFilters(EMPTY_CONTRACT_FILTERS);
                          resetPage();
                        }}
                      >
                        {t('contracts:filters.clearFilters')}
                      </Button>
                    ) : null}
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-9 cursor-pointer"
                      onClick={() => setFilterOpen(true)}
                    >
                      <FunnelIcon className="me-1.5 h-4 w-4" aria-hidden />
                      {t('contracts:filters.button')}
                      {activeFilterCount > 0 ? (
                        <span className="ms-1.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full border border-primary/30 bg-primary/15 px-1 text-[10px] font-semibold text-primary">
                          {activeFilterCount}
                        </span>
                      ) : null}
                    </Button>
                    <ListViewSwitcher value={viewMode} onChange={setViewMode} />
                  </div>
                </div>
              </div>

              <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
                <div
                  className={
                    viewMode === 'table'
                      ? 'flex min-h-0 flex-1 flex-col overflow-hidden scrollbar-none'
                      : 'min-h-0 flex-1 overflow-y-auto scrollbar-none'
                  }
                >
                  {submissionsQuery.isLoading && (
                    <p className="text-sm text-brand-muted">
                      {t('contracts:loading')}
                    </p>
                  )}

                  {submissionsQuery.isError && (
                    <EmptyState
                      message={t('contracts:listLoadFailed')}
                      tone="danger"
                    />
                  )}

                  {!submissionsQuery.isLoading && !submissionsQuery.isError && (
                    <>
                      {filtered.length > 0 ? (
                        <ListViewResults
                          mode={viewMode}
                          cards={
                            <section className="grid grid-cols-1 gap-3">
                              {filtered.map((item) => (
                                <SubmissionListCard
                                  key={item.submissionId}
                                  item={item}
                                  onViewDetail={
                                    can(CONTRACT_ACTION_PERMISSIONS.detail)
                                      ? () => viewDetail(item)
                                      : undefined
                                  }
                                  onEdit={
                                    canEditDraft(item)
                                      ? () => editDraft(item)
                                      : undefined
                                  }
                                />
                              ))}
                            </section>
                          }
                          list={
                            <div className="clm-entity-list">
                              {filtered.map((item) => (
                                <ContractListRow
                                  key={item.submissionId}
                                  item={item}
                                  onViewDetail={
                                    can(CONTRACT_ACTION_PERMISSIONS.detail)
                                      ? () => viewDetail(item)
                                      : undefined
                                  }
                                  onEdit={
                                    canEditDraft(item)
                                      ? () => editDraft(item)
                                      : undefined
                                  }
                                />
                              ))}
                            </div>
                          }
                          table={
                            <ContractTable
                              rows={filtered}
                              canViewDetail={can(
                                CONTRACT_ACTION_PERMISSIONS.detail,
                              )}
                              canEditDraft={canEditDraft}
                              onViewDetail={viewDetail}
                              onEdit={editDraft}
                            />
                          }
                        />
                      ) : (
                        <EmptyState
                          message={contractListEmptyMessage(
                            t,
                            activeTab,
                            Boolean(search.trim() || filtersActive),
                          )}
                        />
                      )}
                    </>
                  )}
                </div>

                {!submissionsQuery.isLoading &&
                  !submissionsQuery.isError &&
                  total > 0 ? (
                  <div className="shrink-0 border-t border-brand-border bg-clm-canvas pt-1.5 sm:pt-2">
                    <ListPagination
                      page={page}
                      totalPages={totalPages}
                      total={total}
                      pageSize={pageSize}
                      onPage={(p) => setListSearch({ page: p })}
                      pageSizeOptions={pageSizeOptions}
                      onPageSizeChange={(n) => {
                        setListSearch({ page: 1, pageSize: n });
                      }}
                    />
                  </div>
                ) : null}
              </div>
            </>
          ) : null}
        </PageBody>
      </Page>

      <ContractFilterSidebar
        open={filterOpen}
        onClose={() => setFilterOpen(false)}
        value={filters}
        departments={departmentOptions}
        vendors={vendorOptions}
        onApply={(next) => {
          setFilters(next);
          resetPage();
        }}
        onClear={() => {
          setFilters(EMPTY_CONTRACT_FILTERS);
          resetPage();
        }}
      />
    </div>
  );
}
