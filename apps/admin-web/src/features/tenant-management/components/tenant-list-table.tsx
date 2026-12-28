import { useNavigate } from '@tanstack/react-router';
import { useTranslation } from '@clm/language';
import type { Tenant } from '../api/tenants-api.js';
import { TenantActionsMenu } from './tenant-actions-menu.js';
import { StatusBadge } from './ui.js';
import { Table } from '../../../components/ui/index.js';

export function TenantListTable({ tenants }: { tenants: Tenant[] }) {
  const { t } = useTranslation();
  const navigate = useNavigate();

  function open(slug: string) {
    void navigate({
      to: '/tenants/$slug',
      params: { slug },
      search: { tab: 'overview' },
    });
  }

  return (
    <Table
      aria-label="Tenants"
      empty={t('tenantManagement:empty')}
      onRowClick={(id) => {
        const hit = tenants.find((tenant) => tenant.id === id);
        if (hit) open(hit.slug);
      }}
      columns={[
        {
          key: 'name',
          label: t('tenantManagement:fields.tenantName'),
          isRowHeader: true,
        },
        { key: 'id', label: t('tenantManagement:fields.tenantId') },
        { key: 'status', label: t('tenantManagement:fields.status') },
        {
          key: 'users',
          label: t('tenantManagement:fields.maxUsersShort'),
          align: 'end',
        },
        {
          key: 'storage',
          label: t('tenantManagement:fields.storageShort'),
          align: 'end',
        },
        { key: 'region', label: t('tenantManagement:fields.region') },
        {
          key: 'actions',
          label: t('tenantManagement:actions.menu'),
          align: 'end',
        },
      ]}
      rows={tenants.map((tenant) => {
        const statusLabel = t(`tenantManagement:statuses.${tenant.status}`, {
          defaultValue: tenant.status,
        });
        return {
          id: tenant.id,
          cells: {
            name: (
              <div>
                <span className="font-medium">{tenant.name}</span>
                {tenant.domain ? (
                  <p className="text-xs text-[var(--admin-muted)]">
                    {tenant.domain}
                  </p>
                ) : null}
              </div>
            ),
            id: <span className="admin-mono text-xs">{tenant.slug}</span>,
            status: (
              <StatusBadge status={tenant.status} label={statusLabel} />
            ),
            users: tenant.userSeats,
            storage: tenant.blobStorageGb,
            region: (
              <span className="admin-mono text-xs">{tenant.regionCode}</span>
            ),
            actions: (
              <TenantActionsMenu
                tenant={tenant}
                onOpen={() => open(tenant.slug)}
              />
            ),
          },
        };
      })}
    />
  );
}
