import { useTranslation } from '@clm/language';
import type { TenantOverviewRow } from '../lib/overview-types.js';
import { UsageMeter } from './usage-meter.js';

function paymentTone(status: string) {
  if (status === 'paid') return 'admin-badge-active';
  if (status === 'overdue') return 'admin-badge-suspended';
  return 'admin-badge-inactive';
}

type Props = {
  row: TenantOverviewRow;
  idPrefix?: string;
};

export function TenantStatusSegments({ row, idPrefix = row.tenantSlug }: Props) {
  const { t } = useTranslation();

  return (
    <div className="cp-tenant-segments cp-tenant-segments-detail">
      <section
        className="cp-segment cp-segment-usage"
        aria-labelledby={`usage-${idPrefix}`}
      >
        <h3 id={`usage-${idPrefix}`} className="cp-segment-title">
          {t('controlPlane:segments.usage')}
        </h3>
        <div className="cp-segment-body">
          <UsageMeter
            label={t('controlPlane:columns.seats')}
            used={row.activeUsers}
            max={row.maxUsers}
          />
          <UsageMeter
            label={t('controlPlane:columns.storage')}
            used={row.storageUsedGb}
            max={row.storageQuotaGb}
            unit="GB"
          />
          <dl className="cp-kv-list">
            <div>
              <dt>{t('controlPlane:columns.apiCalls')}</dt>
              <dd>{row.apiCalls30d.toLocaleString()}</dd>
            </div>
            <div>
              <dt>{t('controlPlane:columns.lastActive')}</dt>
              <dd>{new Date(row.lastActiveAt).toLocaleString()}</dd>
            </div>
          </dl>
        </div>
      </section>

      <section
        className="cp-segment cp-segment-billing"
        aria-labelledby={`billing-${idPrefix}`}
      >
        <h3 id={`billing-${idPrefix}`} className="cp-segment-title">
          {t('controlPlane:segments.billing')}
        </h3>
        <div className="cp-segment-body">
          <p className="cp-billing-amount">${row.amountUsd.toLocaleString()}</p>
          <p className="cp-billing-cycle">
            {t(`controlPlane:billing.${row.billingCycle}`)}
          </p>
          <span className={`admin-badge ${paymentTone(row.paymentStatus)}`}>
            {t(`controlPlane:paymentStatus.${row.paymentStatus}`)}
          </span>
          <dl className="cp-kv-list">
            <div>
              <dt>{t('controlPlane:columns.nextInvoice')}</dt>
              <dd>{row.nextInvoiceDate}</dd>
            </div>
            <div>
              <dt>{t('controlPlane:overview.lastPayment')}</dt>
              <dd>{row.lastPaymentDate}</dd>
            </div>
          </dl>
        </div>
      </section>

      <section
        className="cp-segment cp-segment-licence"
        aria-labelledby={`licence-${idPrefix}`}
      >
        <h3 id={`licence-${idPrefix}`} className="cp-segment-title">
          {t('controlPlane:segments.licence')}
        </h3>
        <div className="cp-segment-body">
          <dl className="cp-kv-list cp-kv-list-inline">
            <div>
              <dt>{t('controlPlane:columns.licensedSeats')}</dt>
              <dd>
                {row.activeUsers} / {row.seatsLicensed}
              </dd>
            </div>
            <div>
              <dt>{t('controlPlane:columns.modules')}</dt>
              <dd>
                {row.modulesEnabled} / {row.modulesLicensed}
              </dd>
            </div>
            <div>
              <dt>{t('controlPlane:columns.storage')}</dt>
              <dd>{row.storageLicensedGb} GB</dd>
            </div>
            <div>
              <dt>{t('controlPlane:columns.contractEnds')}</dt>
              <dd>{row.contractEnds}</dd>
            </div>
          </dl>
        </div>
      </section>
    </div>
  );
}
