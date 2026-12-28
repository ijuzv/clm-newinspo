import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearch } from '@tanstack/react-router';
import { useTranslation } from '@clm/language';
import {
  DocumentTextIcon,
  MagnifyingGlassIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import { Page, PageBody, PageHeader } from '../../../components/layout/page.js';
import { Button } from '../../form-builder/ui/button.js';
import { usePermissions } from '../../../lib/permissions/index.js';
import { fieldSearchInputClass } from '../../../lib/field-styles.js';
import { PERMISSIONS } from '../../../lib/permissions/constants.js';
import {
  clampPageSize,
  pageSizeOptionsForTotal,
} from '../../contract-management/components/filters/page-size-options.js';
import {
  useDeclineRfpInvitation,
  useOpenVendorRfp,
  useProposalList,
} from '../api/queries.js';
import { toast } from '../../form-builder/lib/toast.js';
import { useDebouncedValue } from '../../../lib/use-debounced-value.js';
import type { ProposalRow } from '../api/types.js';
import { EmptyState } from '../../rfp-management/components/procurement-ui.js';
import {
  ListPagination,
  ListViewResults,
  ListViewSwitcher,
  useListPage,
  useListViewMode,
} from '../../user-management/components/shared/entity-ui.js';
import { UmSelect } from '../../user-management/components/shared/um-select.js';
import { ProposalCard } from '../components/proposal-card.js';
import { ProposalListRow } from '../components/proposal-list-row.js';
import { ProposalReasonDialog } from '../components/proposal-reason-dialog.js';
import { ProposalTable } from '../components/proposal-table.js';
import { proposalListStatusValues } from '../lib/proposal-list-status-options.js';

type WorkspaceProps = {
  rfpId?: string;
};

type ProposalListReturnSearch = {
  page: number;
  pageSize: number;
  status?: string;
  rfpId?: string;
};

function ProposalSearch({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <label className="relative block w-full min-w-0">
      <span className="sr-only">{t('proposals:list.searchPlaceholder')}</span>
      <MagnifyingGlassIcon
        className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-brand-ink/45"
        aria-hidden
      />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={t('proposals:list.searchPlaceholder')}
        className={fieldSearchInputClass}
      />
      {value.length > 0 ? (
        <button
          type="button"
          onClick={() => onChange('')}
          className="absolute end-2 top-1/2 flex h-6 w-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md bg-red-100 text-red-400"
          aria-label={t('common:clear', { defaultValue: 'Clear' })}
        >
          <XMarkIcon className="h-3.5 w-3.5" aria-hidden />
        </button>
      ) : null}
    </label>
  );
}

function rfpLabel(rfp: {
  rfpNumber: string | null;
  rfpName: string | null;
}) {
  return `${rfp.rfpNumber ?? rfp.rfpName ?? 'RFP'}`;
}

function ProposalsWorkspace({ rfpId }: WorkspaceProps) {
  const [search, setSearch] = useState('');
  const { t } = useTranslation();
  const navigate = useNavigate();
  const scoped = Boolean(rfpId);
  const urlSearch = useSearch({ strict: false }) as {
    page?: number;
    pageSize?: number;
    status?: string;
    rfpId?: string;
  };
  const { can } = usePermissions();
  const invited =
    can(PERMISSIONS.VIEW_PROPOSAL_VENDOR_LIST) &&
    !can(PERMISSIONS.VIEW_PROPOSAL_INTERNAL_INSIGHTS);
  const [selectedRfpId, setSelectedRfpId] = useState(
    rfpId ?? urlSearch.rfpId ?? '',
  );
  const [showDeclineForm, setShowDeclineForm] = useState(false);
  const localPaging = useListPage();
  const [localPageSize, setLocalPageSize] = useState(10);
  const page = scoped ? localPaging.page : (urlSearch.page ?? 1);
  const pageSize = scoped ? localPageSize : (urlSearch.pageSize ?? 10);
  const declineInvitation = useDeclineRfpInvitation();
  const [statusFilter, setStatusFilter] = useState(urlSearch.status ?? '');
  const debouncedSearch = useDebouncedValue(search.trim());
  const proposalsQuery = useProposalList(
    selectedRfpId || undefined,
    true,
    invited,
    {
      page,
      pageSize,
      status: statusFilter || undefined,
      search: debouncedSearch || undefined,
    },
  );
  const openRfpQuery = useOpenVendorRfp(rfpId ?? '', scoped && invited);
  const [viewMode, setViewMode] = useListViewMode();

  function setListSearch(
    next: {
      page?: number;
      pageSize?: number;
      status?: string;
      rfpId?: string;
    },
    replace = true,
  ): void {
    if (scoped) {
      if (next.page != null) localPaging.setPage(next.page);
      if (next.pageSize != null) {
        setLocalPageSize(next.pageSize);
        localPaging.resetPage();
      }
      return;
    }
    void navigate({
      to: '/proposals',
      search: {
        page: next.page ?? page,
        pageSize: next.pageSize ?? pageSize,
        status:
          next.status !== undefined
            ? next.status || undefined
            : statusFilter || undefined,
        rfpId:
          next.rfpId !== undefined
            ? next.rfpId || undefined
            : selectedRfpId || undefined,
      },
      replace,
    });
  }

  function resetPage(): void {
    if (scoped) localPaging.resetPage();
    else setListSearch({ page: 1 });
  }

  const detailSearch: ProposalListReturnSearch = {
    page,
    pageSize,
    ...(statusFilter ? { status: statusFilter } : {}),
    ...(selectedRfpId ? { rfpId: selectedRfpId } : {}),
  };
  const payload = proposalsQuery.data;
  const proposals = payload?.proposals ?? [];
  const rfpOptions = payload?.rfps ?? [];
  const isVendor = payload?.isVendor === true;
  const openRfp = openRfpQuery.data;
  const canOpenForm = Boolean(
    isVendor && openRfp?.canEdit && openRfp.existingProposalId,
  );
  const canDeclineInvitation = Boolean(isVendor && openRfp?.canDecline);

  async function handleDeclineInvitation(reason: string) {
    if (!openRfp || !canDeclineInvitation) return;
    try {
      await declineInvitation.mutateAsync({
        rfpSubmissionId: openRfp.rfpSubmissionId,
        reason,
      });
      toast.success(
        t('proposals:decline.success', {
          defaultValue: 'RFP invitation declined.',
        }),
      );
      setShowDeclineForm(false);
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : t('proposals:decline.failed', {
              defaultValue: 'Could not decline invitation.',
            }),
      );
    }
  }

  const statusOptions = useMemo(
    () =>
      proposalListStatusValues(invited).map((status) => ({
        value: status,
        label: t(`proposals:status.${status}`, { defaultValue: status }),
      })),
    [invited, t],
  );

  const total = payload?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  const loaded = Boolean(payload) && !proposalsQuery.isPlaceholderData;
  useEffect(() => {
    if (!loaded) return;
    const next = clampPageSize(pageSize, total);
    if (next !== pageSize) {
      setListSearch({ page: 1, pageSize: next });
    }
  }, [loaded, pageSize, total]);

  useEffect(() => {
    if (loaded && page > totalPages) setListSearch({ page: totalPages });
  }, [loaded, page, totalPages]);

  async function handleCreateProposal() {
    if (!canOpenForm || !openRfp?.existingProposalId) return;
    await navigate({
      to: '/proposals/form/$proposalId',
      params: { proposalId: openRfp.existingProposalId },
    });
  }

  function onStatusFilterChange(value: string): void {
    setStatusFilter(value);
    setListSearch({ page: 1, status: value });
  }

  function onSelectedRfpChange(value: string): void {
    setSelectedRfpId(value);
    setListSearch({ page: 1, rfpId: value });
  }

  function onSearchChange(value: string): void {
    setSearch(value);
    resetPage();
  }

  let body = null;
  if (proposalsQuery.isLoading) {
    body = <p className="text-sm text-brand-muted">{t('common:loading')}</p>;
  } else if (proposalsQuery.error) {
    body = (
      <p className="text-sm text-danger">{t('proposals:errors.loadFailed')}</p>
    );
  } else if (proposals.length === 0) {
    body = (
      <EmptyState
        message={
          debouncedSearch || statusFilter || selectedRfpId
            ? t('proposals:list.noMatches')
            : t('proposals:empty')
        }
      />
    );
  } else {
    body = (
      <div
        className={
          viewMode === 'table'
            ? 'flex min-h-0 flex-1 flex-col overflow-hidden pb-2'
            : 'min-h-0 flex-1 overflow-y-auto pb-2'
        }
      >
        <ListViewResults
          mode={viewMode}
          cards={
            <div className="grid grid-cols-1 gap-3">
              {proposals.map((proposal: ProposalRow) => (
                <ProposalCard
                  key={proposal.id}
                  proposal={proposal}
                  listSearch={detailSearch}
                />
              ))}
            </div>
          }
          list={
            <div className="clm-entity-list">
              {proposals.map((proposal: ProposalRow) => (
                <ProposalListRow
                  key={proposal.id}
                  proposal={proposal}
                  vendorList={isVendor}
                  listSearch={detailSearch}
                />
              ))}
            </div>
          }
          table={
            <ProposalTable rows={proposals} listSearch={detailSearch} />
          }
        />
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <div className="flex w-full min-w-0 shrink-0 flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
        <div className="w-full min-w-0 lg:w-80 lg:flex-none">
          <ProposalSearch value={search} onChange={onSearchChange} />
        </div>
        <div className="flex w-full items-center gap-2 sm:justify-end lg:w-auto lg:shrink-0">
          {isVendor ? null : (
            <UmSelect
              filter
              searchable
              value={selectedRfpId}
              onChange={onSelectedRfpChange}
              placeholder={t('proposals:list.allRfps')}
              aria-label={t('proposals:list.selectRfp')}
              className="min-w-0 w-full lg:w-40"
              options={[
                { id: '', label: t('proposals:list.allRfps') },
                ...rfpOptions.map((rfp) => ({
                  id: rfp.id,
                  label: rfpLabel(rfp),
                })),
              ]}
            />
          )}
          <UmSelect
            filter
            value={statusFilter}
            onChange={onStatusFilterChange}
            placeholder={t('proposals:list.filterAll')}
            aria-label={t('proposals:list.filterAll')}
            className="min-w-0 w-full lg:w-40"
            options={[
              { id: '', label: t('proposals:list.filterAll') },
              ...statusOptions.map((o) => ({ id: o.value, label: o.label })),
            ]}
          />
          <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
            <ListViewSwitcher value={viewMode} onChange={setViewMode} />
            {canOpenForm ? (
              <Button size="sm" onClick={() => void handleCreateProposal()}>
                {t('proposals:detail.edit')}
              </Button>
            ) : null}
            {canDeclineInvitation ? (
              <Button
                size="sm"
                variant="outline"
                onClick={() => setShowDeclineForm(true)}
              >
                {t('proposals:decline.button', { defaultValue: 'Decline RFP' })}
              </Button>
            ) : null}
          </div>
        </div>
      </div>
      <ProposalReasonDialog
        open={showDeclineForm && canDeclineInvitation}
        kind="decline"
        pending={declineInvitation.isPending}
        onOpenChange={setShowDeclineForm}
        onConfirm={(reason) => void handleDeclineInvitation(reason)}
      />
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        {body}
        {total > 0 && !proposalsQuery.isLoading && !proposalsQuery.error ? (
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
    </div>
  );
}

export function ProposalsListPage() {
  const { t } = useTranslation();

  return (
    <div className="flex h-full min-h-0 flex-col">
      <Page
        width="wide"
        className="flex min-h-0 flex-1 flex-col overflow-hidden"
      >
        <PageHeader
          title={t('proposals:title')}
          description={t('proposals:description')}
          icon={DocumentTextIcon}
        />
        <PageBody className="flex min-h-0 flex-1 flex-col gap-4 overflow-hidden">
          <ProposalsWorkspace />
        </PageBody>
      </Page>
    </div>
  );
}

export function RfpProposalsPage() {
  const { t } = useTranslation();
  const { rfpId } = useParams({ strict: false }) as { rfpId: string };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <Page
        width="wide"
        className="flex min-h-0 flex-1 flex-col overflow-hidden"
      >
        <PageHeader
          title={t('proposals:title')}
          description={t('proposals:rfpScopedDescription')}
          icon={DocumentTextIcon}
          backTo="/proposals"
        />
        <PageBody className="flex min-h-0 flex-1 flex-col gap-4 overflow-hidden">
          <ProposalsWorkspace rfpId={rfpId} />
        </PageBody>
      </Page>
    </div>
  );
}
