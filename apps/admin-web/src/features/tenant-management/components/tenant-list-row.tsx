import { Link } from '@tanstack/react-router';
import { useTranslation } from '@clm/language';
import type { Tenant } from '../api/tenants-api.js';
import { TenantActionsMenu } from './tenant-actions-menu.js';
import { StatusBadge } from './ui.js';

export function TenantListRow({ tenant }: { tenant: Tenant }) {
  const { t } = useTranslation();

  const statusLabel = t(`tenantManagement:statuses.${tenant.status}`, {
    defaultValue: tenant.status,
  });

  return (
    <Link
      to="/tenants/$slug"
      params={{ slug: tenant.slug }}
      search={{ tab: 'overview' }}
      className="tenant-list-row"
    >
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="tenant-list-row-title">{tenant.name}</p>
          <StatusBadge status={tenant.status} label={statusLabel} />
        </div>
        <p className="tenant-list-row-sub">
          <span className="admin-mono">{tenant.slug}</span>
          {tenant.domain ? (
            <>
              <span className="tenant-card-dot" aria-hidden />
              <span>{tenant.domain}</span>
            </>
          ) : null}
          <span className="tenant-card-dot" aria-hidden />
          <span>{tenant.regionName}</span>
        </p>
        <div className="tenant-list-row-meta">
          <span>
            {tenant.userSeats} {t('tenantManagement:unitSeats')}
          </span>
          <span>
            {tenant.blobStorageGb} {t('tenantManagement:unitStorage')}
          </span>
          <span className="admin-mono">{tenant.regionCode}</span>
        </div>
      </div>
      <div
        className="tenant-list-row-actions"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
        }}
        onKeyDown={(e) => e.stopPropagation()}
      >
        <TenantActionsMenu tenant={tenant} />
      </div>
    </Link>
  );
}
