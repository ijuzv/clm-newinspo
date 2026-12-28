import { PencilSquareIcon } from '@heroicons/react/24/outline';
import { useNavigate } from '@tanstack/react-router';
import { useTranslation } from '@clm/language';
import {
  PermissionGate,
  VENDOR_ACTION_PERMISSIONS,
} from '../../../lib/permissions/index.js';
import { cn } from '../../form-builder/lib/utils.js';
import { MetaField } from '../../../components/meta-field.js';
import { StatusBadge } from '../../user-management/components/shared/entity-ui.js';
import { ntCardClass } from '../../notification-templates/styles/nt-styles.js';
import { formatAppDate } from '../../../lib/datetime/format-app-date.js';
import { isNdaApproved, type VendorListItem } from '../api/types.js';
import { NdaVerifiedBadge } from './nda-verified-badge.js';

const cardActionClass =
  'inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border border-brand-border bg-clm-surface text-brand-muted transition hover:border-primary/40 hover:text-primary';

function formatDate(iso: string | undefined): string {
  return formatAppDate(iso);
}

export function VendorCard({ vendor }: { vendor: VendorListItem }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const contact =
    vendor.contactPersonName?.trim() || vendor.primaryContactName?.trim();
  const email = vendor.email?.trim() || vendor.primaryEmail?.trim();
  const phone = vendor.phone?.trim();

  const goView = () =>
    void navigate({
      to: '/vendor-management/$vendorId',
      params: { vendorId: vendor.id },
    });

  const goEdit = () =>
    void navigate({
      to: '/vendor-management/$vendorId/edit',
      params: { vendorId: vendor.id },
    });

  return (
    <article
      className={cn(ntCardClass, 'group cursor-pointer hover:border-primary/25')}
      onClick={goView}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          goView();
        }
      }}
      role="link"
      tabIndex={0}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-1 items-center gap-1.5">
          <h3 className="text-foreground group-hover:text-primary min-w-0 flex-1 truncate text-sm font-semibold transition-colors">
            {vendor.organisationName}
          </h3>
          {isNdaApproved(vendor.verified) ? <NdaVerifiedBadge /> : null}
        </div>
        <StatusBadge status={vendor.status} />
      </div>

      <p className="text-brand-muted line-clamp-1 text-xs">
        {vendor.organisationCode}
        {email ? ` · ${email}` : ''}
      </p>
      <p className="text-brand-ink/70 line-clamp-2 min-h-8 text-xs">
        {[contact, phone].filter(Boolean).join(' · ') || '—'}
      </p>

      <div
        className="border-brand-border mt-auto flex items-center justify-between gap-2 border-t pt-2"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.stopPropagation()}
      >
        <div className="min-w-0 flex flex-col gap-0.5 text-[11px]">
          <span className="truncate">
            {vendor.countryName ? (
              <>
                <MetaField
                  label={t('vendors:fields.country')}
                  value={vendor.countryName}
                />
                <span className="text-brand-ink/45"> · </span>
              </>
            ) : null}
            <MetaField
              label={t('vendors:fields.updatedAt')}
              value={formatDate(vendor.updatedAt)}
            />
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <PermissionGate permission={VENDOR_ACTION_PERMISSIONS.edit}>
            <button
              type="button"
              className={cardActionClass}
              aria-label={t('vendors:actions.edit')}
              title={t('vendors:actions.edit')}
              onClick={goEdit}
            >
              <PencilSquareIcon className="h-4 w-4" />
            </button>
          </PermissionGate>
        </div>
      </div>
    </article>
  );
}
