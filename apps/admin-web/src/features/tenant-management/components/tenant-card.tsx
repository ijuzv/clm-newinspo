import { Link } from '@tanstack/react-router';
import { useTranslation } from '@clm/language';
import type { Tenant } from '../api/tenants-api.js';
import { TenantActionsMenu } from './tenant-actions-menu.js';
import { StatusBadge } from './ui.js';

type Props = {
  tenant: Tenant;
};

function initial(name: string) {
  const letter = name.trim().charAt(0);
  return letter ? letter.toUpperCase() : '?';
}

export function TenantCard({ tenant }: Props) {
  const { t } = useTranslation();

  const statusLabel = t(`tenantManagement:statuses.${tenant.status}`, {
    defaultValue: tenant.status,
  });

  return (
    <Link
      to="/tenants/$slug"
      params={{ slug: tenant.slug }}
      search={{ tab: 'overview' }}
      className="tenant-card"
    >
      <div className="tenant-card-top">
        <div className="tenant-card-identity">
          <span className="tenant-card-avatar" aria-hidden>
            {initial(tenant.name)}
          </span>
          <div className="min-w-0">
            <div className="tenant-card-heading">
              <span className="tenant-card-title">{tenant.name}</span>
              <div className="tenant-card-badges">
                <StatusBadge status={tenant.status} label={statusLabel} />
              </div>
            </div>
            <p className="tenant-card-domain">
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
          </div>
        </div>

        <div
          className="tenant-card-actions"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          onKeyDown={(e) => e.stopPropagation()}
        >
          <TenantActionsMenu tenant={tenant} />
        </div>
      </div>

      <div className="tenant-card-stats">
        <div className="tenant-card-stat">
          <span className="tenant-card-stat-label">
            {t('tenantManagement:fields.maxUsersShort')}
          </span>
          <span className="tenant-card-stat-value">
            {tenant.userSeats} {t('tenantManagement:unitSeats')}
          </span>
        </div>
        <div className="tenant-card-stat">
          <span className="tenant-card-stat-label">
            {t('tenantManagement:fields.storageShort')}
          </span>
          <span className="tenant-card-stat-value">
            {tenant.blobStorageGb} {t('tenantManagement:unitStorage')}
          </span>
        </div>
        <div className="tenant-card-stat">
          <span className="tenant-card-stat-label">
            {t('tenantManagement:fields.region')}
          </span>
          <span className="tenant-card-stat-value admin-mono">
            {tenant.regionCode}
          </span>
        </div>
      </div>

      <span className="tenant-card-chevron" aria-hidden>
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
          <path
            d="M6 4l4 4-4 4"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
    </Link>
  );
}

