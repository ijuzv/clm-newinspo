import { useMemo, useState } from 'react';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { Spinner } from '@heroui/react';
import { useTranslation } from '@clm/language';
import { fetchTenants } from '../api/tenants-api.js';
import { useListViewMode } from '../components/list-view-mode.js';
import { TenantListCollection } from '../components/tenant-list-collection.js';
import { EmptyPanel, Page, PageHeader } from '../components/ui.js';
import {
  Button,
  ErrorPage,
  Input,
  Select,
  ViewSwitcher,
} from '../../../components/ui/index.js';
import { PermissionGate } from '../../../lib/permissions/permission-gate.js';
import { PERMISSIONS } from '../../../lib/permissions/constants.js';
import { TENANT_STATUSES } from '../lib/feature-catalog.js';
import { moduleIcon } from '../../../lib/shell/module-icons.js';

export function TenantListPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const searchParams = useSearch({ strict: false });
  const statusFilter =
    typeof searchParams.status === 'string' && searchParams.status
      ? searchParams.status
      : 'all';
  const [viewMode, setViewMode] = useListViewMode();
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const tenantsQuery = useQuery({
    queryKey: ['tenants'],
    queryFn: fetchTenants,
  });

  const setStatusFilter = (status: string) => {
    void navigate({
      to: '/tenants',
      search: { status: status === 'all' ? undefined : status },
      replace: true,
    });
  };

  const filtered = useMemo(() => {
    const list = tenantsQuery.data ?? [];
    const q = query.trim().toLowerCase();
    return list.filter((tenant) => {
      if (statusFilter !== 'all' && tenant.status !== statusFilter) return false;
      if (!q) return true;
      return (
        tenant.name.toLowerCase().includes(q) ||
        tenant.slug.toLowerCase().includes(q) ||
        tenant.displayId.toLowerCase().includes(q) ||
        tenant.email.toLowerCase().includes(q)
      );
    });
  }, [tenantsQuery.data, query, statusFilter]);

  const count = filtered.length;
  const description = tenantsQuery.isLoading
    ? t('tenantManagement:description')
    : t('tenantManagement:listSummary', { count });
  const TenantsIcon = moduleIcon('BuildingOffice2Icon');

  return (
    <Page>
      <PageHeader
        icon={TenantsIcon}
        eyebrow={t('tenantManagement:eyebrow')}
        title={t('tenantManagement:title')}
        description={description}
        actions={
          <PermissionGate code={PERMISSIONS.CREATE_TENANT}>
            <Button
              size="sm"
              onPress={() => void navigate({ to: '/tenants/new' })}
            >
              {t('tenantManagement:newTenant')}
            </Button>
          </PermissionGate>
        }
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
              onPress: () => setQuery(search),
            }}
          />
        </div>
        <div className="ui-toolbar-end">
          <Select
            filter
            aria-label="Status filter"
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { id: 'all', label: t('controlPlane:dashboard.statusAll') },
              ...TENANT_STATUSES.map((status) => ({
                id: status,
                label: t(`tenantManagement:statuses.${status}`, {
                  defaultValue: status,
                }),
              })),
            ]}
          />
          <ViewSwitcher value={viewMode} onChange={setViewMode} />
        </div>
      </div>

      {tenantsQuery.isLoading ? (
        <div className="flex justify-center py-16">
          <Spinner size="sm" />
        </div>
      ) : tenantsQuery.isError ? (
        <ErrorPage
          compact
          error={tenantsQuery.error}
          onRetry={() => void tenantsQuery.refetch()}
        />
      ) : count === 0 ? (
        <EmptyPanel
          title={t('tenantManagement:empty')}
          description={t('tenantManagement:emptyHint')}
          action={
            <PermissionGate code={PERMISSIONS.CREATE_TENANT}>
              <Button
                size="sm"
                onPress={() => void navigate({ to: '/tenants/new' })}
              >
                {t('tenantManagement:newTenant')}
              </Button>
            </PermissionGate>
          }
        />
      ) : (
        <TenantListCollection tenants={filtered} mode={viewMode} />
      )}
    </Page>
  );
}
