import { useQuery } from '@tanstack/react-query';
import { Spinner } from '@heroui/react';
import { useTranslation } from '@clm/language';
import { fetchTenantOverviewBySlug } from '../../control-plane/api/control-plane-api.js';
import { TenantStatusSegments } from '../../control-plane/components/tenant-status-segments.js';
import {
  fetchMonitoringSummary,
  fetchCostSummary,
} from '../../tenant-monitoring/api/monitoring-api.js';
import type { Tenant } from '../api/tenants-api.js';
import { StatTile } from './ui.js';

function pct(used: number, max: number) {
  if (max <= 0) return 0;
  return Math.round((used / max) * 100);
}

function displayText(value?: string | null) {
  return value?.trim() || '—';
}

type Props = {
  slug: string;
  tenant: Tenant;
};

export function TenantStatusOverviewPanel({ slug, tenant }: Props) {
  const { t } = useTranslation();

  const overviewQuery = useQuery({
    queryKey: ['tenant-overview', slug],
    queryFn: () => fetchTenantOverviewBySlug(slug),
  });

  const summaryQuery = useQuery({
    queryKey: ['monitoring-summary', slug, 'dev'],
    queryFn: () => fetchMonitoringSummary(slug, 'dev'),
    refetchInterval: 30000,
  });

  const costQuery = useQuery({
    queryKey: ['cost-summary', slug],
    queryFn: () => fetchCostSummary(slug),
  });

  if (overviewQuery.isLoading) {
    return (
      <div className="tenant-overview-loading">
        <Spinner size="sm" />
      </div>
    );
  }

  if (overviewQuery.isError) {
    return (
      <p className="text-sm text-danger">{t('controlPlane:loadFailed')}</p>
    );
  }

  if (!overviewQuery.data) {
    return null;
  }

  const row = overviewQuery.data;
  const summary = summaryQuery.data;
  const cost = costQuery.data;

  const maxUsers = tenant.userSeats > 0 ? tenant.userSeats : row.maxUsers;
  const storageQuotaGb =
    tenant.blobStorageGb > 0 ? tenant.blobStorageGb : row.storageQuotaGb;
  const storageUsedGb = summary?.storage?.bytes
    ? Number((summary.storage.bytes / (1024 * 1024 * 1024)).toFixed(2))
    : row.storageUsedGb;

  const seatPct = pct(row.activeUsers, maxUsers);
  const storagePct = pct(storageUsedGb, storageQuotaGb);

  const amountUsd = cost?.currentMonth?.cost ?? row.amountUsd;
  const displayAmount = `$${amountUsd.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

  const modulesEnabled = tenant.modules?.length ?? row.modulesEnabled;
  const modulesLicensed = Math.max(modulesEnabled, row.modulesLicensed);

  const mergedRow = {
    ...row,
    maxUsers,
    storageQuotaGb,
    storageUsedGb,
    amountUsd,
    apiCalls30d: summary?.api?.requests ?? row.apiCalls30d,
    modulesEnabled,
    modulesLicensed,
    seatsLicensed: maxUsers,
  };

  return (
    <div className="tenant-overview">
      <section className="admin-panel tenant-overview-kpis">
        <div className="admin-panel-header">
          <h2 className="admin-panel-title">
            {t('tenantManagement:overview.atAGlance')}
          </h2>
        </div>
        <div className="admin-panel-body">
          <div className="tenant-overview-kpi-grid">
            <StatTile
              label={t('controlPlane:overview.seatUtilization')}
              value={`${seatPct}%`}
            />
            <StatTile
              label={t('controlPlane:overview.storageUtilization')}
              value={`${storagePct}%`}
            />
            <StatTile
              label={t('controlPlane:columns.amount')}
              value={displayAmount}
            />
            <StatTile
              label={t('controlPlane:overview.modulesActive')}
              value={`${modulesEnabled} / ${modulesLicensed}`}
            />
          </div>
        </div>
      </section>

      <section className="admin-panel tenant-overview-detail">
        <div className="admin-panel-header">
          <div>
            <h2 className="admin-panel-title">
              {t('tenantManagement:overview.detailsTitle')}
            </h2>
            <p className="admin-panel-desc">
              {t('tenantManagement:overview.detailsDescription')}
            </p>
          </div>
        </div>

        <div className="admin-panel-body tenant-overview-meta-wrap">
          <dl className="tenant-overview-meta">
            <div>
              <dt>{t('tenantManagement:fields.tenantName')}</dt>
              <dd>{displayText(tenant.name)}</dd>
            </div>
            <div>
              <dt>{t('tenantManagement:fields.email')}</dt>
              <dd>{displayText(tenant.email)}</dd>
            </div>
            <div>
              <dt>{t('tenantManagement:fields.domainName')}</dt>
              <dd>{displayText(tenant.domain)}</dd>
            </div>
            <div>
              <dt>{t('tenantManagement:fields.tenantId')}</dt>
              <dd className="admin-mono">{displayText(tenant.slug)}</dd>
            </div>
            <div>
              <dt>{t('tenantManagement:fields.expectedUsers')}</dt>
              <dd>
                {tenant.expectedUserCount == null
                  ? '—'
                  : tenant.expectedUserCount.toLocaleString()}
              </dd>
            </div>
          </dl>
          <div className="tenant-overview-meta-notes">
            <dl className="tenant-overview-meta-note">
              <dt>{t('tenantManagement:fields.whatTheyWant')}</dt>
              <dd>{displayText(tenant.description)}</dd>
            </dl>
            <dl className="tenant-overview-meta-note">
              <dt>{t('tenantManagement:fields.businessUseCase')}</dt>
              <dd>{displayText(tenant.businessUseCase)}</dd>
            </dl>
          </div>
        </div>

        <div className="admin-panel-body admin-panel-body-flush tenant-overview-segments">
          <TenantStatusSegments row={mergedRow} />
        </div>
      </section>
    </div>
  );
}
