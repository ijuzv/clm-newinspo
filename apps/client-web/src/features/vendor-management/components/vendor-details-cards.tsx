import type { ReactNode } from 'react';
import { useTranslation } from '@clm/language';
import { cn } from '../../form-builder/lib/utils.js';
import { Card } from '../../form-builder/ui/card.js';
import type { VendorDetail } from '../api/types.js';

function Fact({
  label,
  value,
  wide,
}: {
  label: string;
  value: string;
  wide?: boolean;
}) {
  return (
    <div className={wide ? 'min-w-0 sm:col-span-2 lg:col-span-full' : 'min-w-0'}>
      <dt className="text-[10px] font-semibold uppercase tracking-wider text-brand-ink/55">
        {label}
      </dt>
      <dd className="mt-0.5 whitespace-pre-wrap text-sm font-medium text-foreground">
        {value || '—'}
      </dd>
    </div>
  );
}

function DetailCard({
  title,
  children,
  columns = 3,
  /** Match sibling column height from tablet up (Identity beside NDA). */
  fill,
}: {
  title: string;
  children: ReactNode;
  columns?: 1 | 2 | 3;
  fill?: boolean;
}) {
  const grid =
    columns === 1
      ? 'grid grid-cols-1 gap-x-6 gap-y-2'
      : columns === 2
        ? 'grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-2'
        : 'grid grid-cols-1 gap-x-6 gap-y-2 min-[400px]:grid-cols-2 sm:grid-cols-2 lg:grid-cols-3';

  return (
    <Card
      className={cn(
        'border-brand-border shadow-md',
        fill && 'md:flex md:h-full md:min-h-0 md:flex-col',
      )}
    >
      <div className="px-3 pt-2.5 pb-1 sm:px-4">
        <h2 className="text-sm font-semibold text-brand-ink/55">{title}</h2>
      </div>
      <dl
        className={cn(
          grid,
          'px-3 pt-1 pb-3 sm:px-4',
          fill && 'md:flex-1',
        )}
      >
        {children}
      </dl>
    </Card>
  );
}

function dash(v: string | null | undefined): string {
  return v?.trim() || '—';
}

export function VendorDetailsCards({
  vendor,
  nda,
}: {
  vendor: VendorDetail;
  /** Vendor NDA card. Beside logo + identity from tablet up; first on a phone. */
  nda?: ReactNode;
}) {
  const { t } = useTranslation();
  const email = vendor.email?.trim() || vendor.primaryEmail?.trim() || '';
  const contact =
    vendor.contactPersonName?.trim() || vendor.primaryContactName?.trim() || '';

  const logo = vendor.logoUrl ? (
    <Card className="border-brand-border p-3 shadow-md sm:p-4">
      <img
        src={vendor.logoUrl}
        alt=""
        className="h-16 w-16 rounded-lg border border-brand-border bg-clm-surface object-cover"
      />
    </Card>
  ) : null;

  const identity = (fill = false) => (
    <DetailCard title={t('vendors:form.identity')} fill={fill}>
      <Fact
        label={t('vendors:fields.organisationName')}
        value={vendor.organisationName}
      />
      <Fact
        label={t('vendors:fields.organisationCode')}
        value={vendor.organisationCode}
      />
      <Fact label={t('vendors:fields.legalName')} value={dash(vendor.legalName)} />
      <Fact label={t('vendors:fields.tradeName')} value={dash(vendor.tradeName)} />
      <Fact
        label={t('vendors:fields.organisationType')}
        value={
          vendor.categories.map((category) => category.name).join(', ') || '—'
        }
      />
      <Fact label={t('vendors:fields.industry')} value={dash(vendor.industry)} />
      <Fact
        label={t('vendors:fields.description')}
        value={dash(vendor.description)}
        wide
      />
    </DetailCard>
  );

  return (
    <div className="space-y-2">
      {nda ? (
        <div className="grid grid-cols-1 items-stretch gap-2 md:grid-cols-2">
          <div className="order-2 flex min-h-0 flex-col gap-2 md:order-1 md:h-full">
            {logo}
            <div className="min-h-0 md:flex-1">{identity(true)}</div>
          </div>
          <div className="order-1 flex min-h-0 md:order-2 md:h-full">{nda}</div>
        </div>
      ) : (
        <>
          {logo}
          {identity()}
        </>
      )}

      <div className="grid grid-cols-1 gap-2 lg:grid-cols-[minmax(0,7fr)_minmax(0,3fr)]">
        <DetailCard title={t('vendors:form.contact')} columns={2}>
          <Fact
            label={t('vendors:fields.contactPersonName')}
            value={dash(contact)}
          />
          <Fact label={t('vendors:fields.email')} value={dash(email)} />
          <Fact label={t('vendors:fields.phone')} value={dash(vendor.phone)} />
          <Fact
            label={t('vendors:fields.alternatePhone')}
            value={dash(vendor.alternatePhone)}
          />
          <Fact
            label={t('vendors:fields.secondaryContactName')}
            value={dash(vendor.secondaryContactName)}
          />
          <Fact
            label={t('vendors:fields.secondaryEmail')}
            value={dash(vendor.secondaryEmail)}
          />
          <Fact label={t('vendors:fields.fax')} value={dash(vendor.fax)} />
          <Fact
            label={t('vendors:fields.websiteUrl')}
            value={dash(vendor.websiteUrl)}
          />
          <Fact
            label={t('vendors:fields.linkedinUrl')}
            value={dash(vendor.linkedinUrl)}
          />
        </DetailCard>

        <DetailCard title={t('vendors:form.address')} columns={1}>
          <Fact
            label={t('vendors:fields.addressLine1')}
            value={dash(vendor.addressLine1)}
          />
          <Fact
            label={t('vendors:fields.addressLine2')}
            value={dash(vendor.addressLine2)}
          />
          <Fact label={t('vendors:fields.landmark')} value={dash(vendor.landmark)} />
          <Fact label={t('vendors:fields.zipCode')} value={dash(vendor.zipCode)} />
          <Fact
            label={t('vendors:fields.country')}
            value={dash(vendor.countryName)}
          />
          <Fact label={t('vendors:fields.state')} value={dash(vendor.stateName)} />
          <Fact label={t('vendors:fields.city')} value={dash(vendor.cityName)} />
        </DetailCard>
      </div>
    </div>
  );
}
