import { useMemo, useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { Spinner } from '@heroui/react';
import { useTranslation } from '@clm/language';
import { fetchTenants } from '../../tenant-management/api/tenants-api.js';
import {
  ErrorPage,
  Input,
  ListCollection,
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
import { moduleIcon } from '../../../lib/shell/module-icons.js';

export function ActivationPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [tab, setTab] = useState<'ready' | 'active'>('ready');
  const [view, setView] = useListViewMode('table');
  const ActivationIcon = moduleIcon('SparklesIcon');

  const query = useQuery({
    queryKey: ['tenants-activation'],
    queryFn: fetchTenants,
  });

  const rows = useMemo(() => {
    const list = (query.data ?? []).filter((tenant) =>
      tab === 'ready'
        ? tenant.status === 'provisioned'
        : tenant.status === 'active',
    );
    const q = appliedSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (tenant) =>
        tenant.name.toLowerCase().includes(q) ||
        tenant.slug.toLowerCase().includes(q) ||
        tenant.displayId.toLowerCase().includes(q),
    );
  }, [query.data, appliedSearch, tab]);

  function openTenant(id: string) {
    const tenant = rows.find((r) => r.id === id);
    if (!tenant) return;
    void navigate({
      to: '/tenants/$slug',
      params: { slug: tenant.slug },
      search: { tab: 'overview' },
    });
  }

  return (
    <Page>
      <PageHeader
        icon={ActivationIcon}
        title={t('organizationOnboarding:activation.title')}
        description={t('organizationOnboarding:activation.description')}
      />
      <Tab
        aria-label="Activation tabs"
        items={[
          { id: 'ready', label: 'Ready to Activate' },
          { id: 'active', label: 'Active' },
        ]}
        value={tab}
        onChange={setTab}
      />

      <div className="ui-toolbar">
        <div className="ui-toolbar-start">
          <Input
            aria-label="Search tenants"
            placeholder="Search tenants…"
            value={search}
            onChange={setSearch}
            searchAction={{
              label: 'Search',
              onPress: () => setAppliedSearch(search),
            }}
          />
        </div>
        <div className="ui-toolbar-end">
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
          title={t('organizationOnboarding:activation.empty')}
          description={t('organizationOnboarding:activation.emptyHint')}
        />
      ) : (
        <ListCollection
          mode={view}
          items={rows}
          empty="No tenants in this tab."
          getId={(tenant) => tenant.id}
          onOpen={openTenant}
          columns={[
            { key: 'name', label: 'Tenant' },
            { key: 'status', label: 'Status' },
          ]}
          card={(tenant) => ({
            title: tenant.name,
            description: `${tenant.displayId} · ${tenant.slug}`,
            badge: <StatusBadge status={tenant.status} />,
            meta: <span>{tenant.regionName}</span>,
          })}
          cells={(tenant) => ({
            name: (
              <div>
                <div>{tenant.name}</div>
                <div className="text-xs text-[var(--admin-muted)]">
                  {tenant.displayId}
                </div>
              </div>
            ),
            status: <StatusBadge status={tenant.status} />,
          })}
        />
      )}
    </Page>
  );
}
