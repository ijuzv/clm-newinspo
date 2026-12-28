import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Spinner } from '@heroui/react';
import { useTranslation } from '@clm/language';
import {
  fetchProvisionings,
  type ProvisioningListItem,
  type ProvisioningTab,
} from '../api/provisioning-api.js';
import {
  ErrorPage,
  Input,
  ListCollection,
  Select,
  Tab,
  ViewSwitcher,
} from '../../../components/ui/index.js';
import {
  EmptyPanel,
  Page,
  PageHeader,
  StatusBadge,
} from '../../tenant-management/components/ui.js';
import { useListViewMode } from '../../tenant-management/components/list-view-mode.js';
import { usePermissions } from '../../../lib/profile/store.js';
import { moduleIcon } from '../../../lib/shell/module-icons.js';
import { formatStatusLabel } from '../../../lib/format-status.js';

const TABS: { id: ProvisioningTab; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'queue', label: 'Queue' },
  { id: 'mine', label: 'My tasks' },
];

function uniqueOptions(values: string[]) {
  return [...new Set(values.filter(Boolean))]
    .sort((a, b) => a.localeCompare(b))
    .map((id) => ({ id, label: formatStatusLabel(id) }));
}

function resolveListTab(
  tab: unknown,
  isAdmin: boolean,
): ProvisioningTab {
  if (tab === 'queue' || tab === 'mine') return tab;
  if (tab === 'all' && isAdmin) return 'all';
  return isAdmin ? 'all' : 'queue';
}

export function ProvisioningDashboardPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const searchParams = useSearch({ strict: false }) as {
    status?: string;
    tab?: 'queue' | 'mine' | 'all';
  };
  const { isAdmin } = usePermissions();
  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [tab, setTab] = useState<ProvisioningTab>(() =>
    resolveListTab(searchParams.tab, isAdmin),
  );
  const tabs = isAdmin ? TABS : TABS.filter((t) => t.id !== 'all');
  const statusFilter =
    typeof searchParams.status === 'string' && searchParams.status
      ? searchParams.status
      : 'all';
  const [regionFilter, setRegionFilter] = useState('all');
  const [view, setView] = useListViewMode('cards');
  const ProvisioningIcon = moduleIcon('QueueListIcon');

  useEffect(() => {
    if (searchParams.tab == null) return;
    setTab(resolveListTab(searchParams.tab, isAdmin));
  }, [searchParams.tab, isAdmin]);

  const setStatusFilter = (status: string) => {
    void navigate({
      to: '/organizations/provisioning',
      search: {
        status: status === 'all' ? undefined : status,
        tab: searchParams.tab,
      },
      replace: true,
    });
  };

  const listKey = ['provisionings', tab, appliedSearch] as const;
  const query = useQuery({
    queryKey: listKey,
    queryFn: () =>
      fetchProvisionings({
        tab,
        search: appliedSearch.trim() || undefined,
      }),
  });

  const skipFirstInvalidate = useRef(true);
  useEffect(() => {
    if (skipFirstInvalidate.current) {
      skipFirstInvalidate.current = false;
      return;
    }
    void queryClient.invalidateQueries({ queryKey: ['provisionings'] });
  }, [
    tab,
    appliedSearch,
    statusFilter,
    regionFilter,
    queryClient,
  ]);

  const allRows: ProvisioningListItem[] = query.data ?? [];
  const statusOptions = useMemo(() => {
    const fromRows = uniqueOptions(allRows.map((r) => r.status));
    if (
      statusFilter !== 'all' &&
      !fromRows.some((o) => o.id === statusFilter)
    ) {
      return [
        { id: statusFilter, label: formatStatusLabel(statusFilter) },
        ...fromRows,
      ];
    }
    return fromRows;
  }, [allRows, statusFilter]);

  const rows = useMemo(
    () =>
      allRows.filter((r) => {
        if (statusFilter !== 'all' && r.status !== statusFilter) return false;
        if (regionFilter !== 'all' && r.tenant.region.name !== regionFilter) {
          return false;
        }
        return true;
      }),
    [allRows, statusFilter, regionFilter],
  );

  function openJob(id: string) {
    void navigate({
      to: '/organizations/provisioning/$jobId',
      params: { jobId: id },
      search: { from: tab },
    });
  }

  return (
    <Page>
      <PageHeader
        icon={ProvisioningIcon}
        title={t('organizationOnboarding:provisioning.title')}
        description={t('organizationOnboarding:provisioning.description')}
      />
      <Tab
        aria-label="Provisioning tabs"
        items={tabs}
        value={tab}
        onChange={(id) => setTab(id)}
      />

      <div className="ui-toolbar-aligned-wrap">
        <div className="ui-toolbar ui-toolbar-aligned">
          <Input
            className="ui-toolbar-search"
            aria-label="Search provisioning"
            placeholder="Search provisioning…"
            value={search}
            onChange={setSearch}
            searchAction={{
              label: 'Search',
              onPress: () => setAppliedSearch(search),
            }}
          />
          <Select
            filter
            aria-label="Status"
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { id: 'all', label: 'All statuses' },
              ...statusOptions,
            ]}
          />
          <Select
            filter
            aria-label="Region"
            value={regionFilter}
            onChange={setRegionFilter}
            options={[
              { id: 'all', label: 'All regions' },
              ...uniqueOptions(allRows.map((r) => r.tenant.region.name)),
            ]}
          />
          <ViewSwitcher value={view} onChange={setView} />
        </div>
      </div>

      {query.isLoading ? (
        <div className="flex justify-center py-16">
          <Spinner size="sm" />
        </div>
      ) : query.isError ? (
        <ErrorPage
          compact
          error={query.error}
          onRetry={() => void query.refetch()}
        />
      ) : rows.length === 0 ? (
        <EmptyPanel
          title={t('organizationOnboarding:provisioning.empty')}
          description={t('organizationOnboarding:provisioning.emptyHint')}
        />
      ) : (
        <ListCollection
          mode={view}
          items={rows}
          empty="No provisioning jobs."
          getId={(r) => r.id}
          onOpen={openJob}
          columns={[
            { key: 'tenant', label: 'Tenant' },
            { key: 'status', label: 'Status' },
            { key: 'progress', label: 'Steps' },
            { key: 'region', label: 'Region' },
          ]}
          card={(r) => ({
            title: r.tenant.name,
            description: `${r.tenant.displayId} · ${r.tenant.slug}`,
            badge: <StatusBadge status={r.status} />,
            progress: r.stepProgress,
            meta: (
              <>
                <span>{r.tenant.region.name}</span>
                {r.canComplete ? <span>Ready to complete</span> : null}
              </>
            ),
          })}
          cells={(r) => ({
            tenant: (
              <div>
                <div>{r.tenant.name}</div>
                <div className="text-xs text-[var(--admin-muted)]">
                  {r.tenant.displayId}
                </div>
              </div>
            ),
            status: <StatusBadge status={r.status} />,
            progress: `${r.stepProgress.done}/${r.stepProgress.total}`,
            region: r.tenant.region.name,
          })}
        />
      )}
    </Page>
  );
}
