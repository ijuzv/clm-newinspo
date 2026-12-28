import { useMemo } from 'react';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from '@clm/language';
import { createTenant } from '../api/tenants-api.js';
import {
  TenantForm,
  type TenantFormValues,
} from '../components/tenant-form.js';
import { Page, PageHeader, Panel } from '../components/ui.js';
import { BackLink } from '../../../components/ui/index.js';
import { PermissionGate } from '../../../lib/permissions/permission-gate.js';
import { PERMISSIONS } from '../../../lib/permissions/constants.js';
import { getErrorMessage, refreshQueries } from '../../../lib/api.js';
import { toastError, toastSuccess } from '../../../lib/toast.js';

const EMPTY: TenantFormValues = {
  name: '',
  email: '',
  domain: '',
  status: 'draft',
  maxUsers: 10,
  storageQuotaGb: 10,
  region: 'ap-southeast-2',
  description: '',
  businessUseCase: '',
  expectedUserCount: null,
};

export function TenantCreatePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const search = useSearch({ strict: false }) as Record<
    string,
    string | undefined
  >;

  const initial = useMemo<TenantFormValues>(
    () => ({
      name: search.name ?? '',
      email: search.email ?? '',
      domain: search.domain ?? '',
      status: 'draft',
      maxUsers: Number(search.maxUsers) || 10,
      storageQuotaGb: Number(search.storageQuotaGb) || 10,
      region: search.region ?? 'ap-southeast-2',
      description: '',
      businessUseCase: '',
      expectedUserCount: null,
    }),
    [search],
  );

  const createMutation = useMutation({
    mutationFn: createTenant,
    onSuccess: async () => {
      await refreshQueries(queryClient, ['tenants']);
      toastSuccess(t('tenantManagement:created'));
      void navigate({ to: '/tenants' });
    },
    onError: (err) =>
      toastError(getErrorMessage(err, t('tenantManagement:createFailed'))),
  });

  return (
    <Page narrow>
      <PageHeader
        back={
          <BackLink to="/tenants" label={t('tenantManagement:backToList')} />
        }
        eyebrow={t('tenantManagement:eyebrow')}
        title={t('tenantManagement:createTitle')}
        description={t('tenantManagement:createDescription')}
      />

      <PermissionGate code={PERMISSIONS.CREATE_TENANT}>
        <Panel>
          <TenantForm
            mode="create"
            initial={initial.slug ? initial : EMPTY}
            submitting={createMutation.isPending}
            error={null}
            onSubmit={(values) => {
              createMutation.mutate(values);
            }}
            onCancel={() => void navigate({ to: '/tenants' })}
          />
        </Panel>
      </PermissionGate>
    </Page>
  );
}
