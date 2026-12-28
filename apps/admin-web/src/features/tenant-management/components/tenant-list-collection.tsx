import type { Tenant } from '../api/tenants-api.js';
import type { ListViewMode } from './list-view-mode.js';
import { TenantCard } from './tenant-card.js';
import { TenantListRow } from './tenant-list-row.js';
import { TenantListTable } from './tenant-list-table.js';

export function TenantListCollection({
  tenants,
  mode,
}: {
  tenants: Tenant[];
  mode: ListViewMode;
}) {
  if (mode === 'table') {
    return <TenantListTable tenants={tenants} />;
  }

  if (mode === 'list') {
    return (
      <div className="tenant-list-rows">
        {tenants.map((tenant) => (
          <TenantListRow key={tenant.id} tenant={tenant} />
        ))}
      </div>
    );
  }

  return (
    <div className="tenant-card-list">
      {tenants.map((tenant) => (
        <TenantCard key={tenant.id} tenant={tenant} />
      ))}
    </div>
  );
}
