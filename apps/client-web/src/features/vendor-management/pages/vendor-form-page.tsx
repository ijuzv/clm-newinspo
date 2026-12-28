import { BuildingOffice2Icon } from '@heroicons/react/24/outline';
import { useNavigate, useParams } from '@tanstack/react-router';
import { Surface } from '@heroui/react';
import { useTranslation } from '@clm/language';
import { PageHeader } from '../../../components/layout/page.js';
import { FeatureScrollPage } from '../../rfp-management/components/procurement-ui.js';
import { useProfileStore } from '../../../lib/profile/store.js';
import { useQueryClient } from '@tanstack/react-query';
import { useInvalidateVendors, vendorKeys } from '../api/queries.js';
import { VendorForm } from '../components/vendor-form.js';

export function VendorFormPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const invalidate = useInvalidateVendors();
  const queryClient = useQueryClient();
  const isVendorRole = useProfileStore((s) => s.hasRoleCode('vendor'));
  const loadProfile = useProfileStore((s) => s.load);
  const params = useParams({ strict: false });
  const vendorId =
    typeof params.vendorId === 'string' && params.vendorId !== 'new'
      ? params.vendorId
      : undefined;
  const isCreate = !vendorId;

  return (
    <FeatureScrollPage
      width="default"
      formSurface
      bodyClassName="flex flex-col gap-4"
      header={
        <PageHeader
          title={
            isCreate
              ? t('vendors:form.createVendor')
              : t('vendors:form.editVendor')
          }
          description={t('vendors:description')}
          icon={BuildingOffice2Icon}
          backTo={
            vendorId
              ? `/vendor-management/${vendorId}`
              : '/vendor-management'
          }
          backLabel={
            vendorId
              ? t('vendors:form.viewVendor')
              : t('vendors:actions.back')
          }
        />
      }
    >
      <Surface className="overflow-visible rounded-xl border border-brand-border bg-clm-surface p-6">
        <VendorForm
          vendorId={vendorId}
          readOnly={false}
          onSaved={async () => {
            if (!vendorId) return;
            await Promise.all([
              queryClient.invalidateQueries({ queryKey: vendorKeys.all }),
              isVendorRole ? loadProfile({ force: true }) : undefined,
            ]);
            await navigate({
              to: '/vendor-management/$vendorId',
              params: { vendorId },
            });
          }}
          onCreated={(id) => {
            invalidate();
            if (id) {
              void navigate({
                to: '/vendor-management/$vendorId',
                params: { vendorId: id },
              });
            } else {
              void navigate({ to: '/vendor-management' });
            }
          }}
        />
      </Surface>
    </FeatureScrollPage>
  );
}
