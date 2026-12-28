import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Spinner } from '@heroui/react';
import { useTranslation } from '@clm/language';
import {
  fetchTenants,
  toFormValues,
  updateTenant,
  tenantAdminAction,
} from '../../tenant-management/api/tenants-api.js';
import {
  TenantForm,
  type TenantFormValues,
} from '../../tenant-management/components/tenant-form.js';
import {
  Page,
  PageHeader,
  Panel,
  StatusBadge,
} from '../../tenant-management/components/ui.js';
import { getErrorMessage, refreshQueries } from '../../../lib/api.js';
import { formatStatusLabel } from '../../../lib/format-status.js';
import { toastError, toastSuccess } from '../../../lib/toast.js';
import { usePermissions } from '../../../lib/profile/store.js';
import { moduleIcon } from '../../../lib/shell/module-icons.js';

export function OnboardingWorkspacePage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { isGuest } = usePermissions();
  const OnboardingIcon = moduleIcon('RocketLaunchIcon');

  const query = useQuery({
    queryKey: ['tenants', 'workspace-onboarding'],
    queryFn: fetchTenants,
  });

  const tenant = query.data?.[0];
  const invited = tenant?.status === 'invited';
  const statusLabel = tenant
    ? t(`tenantManagement:statuses.${tenant.status}`, {
        defaultValue: formatStatusLabel(tenant.status),
      })
    : '';

  const saveMutation = useMutation({
    mutationFn: async (values: TenantFormValues) => {
      if (!tenant) return;
      await updateTenant(tenant.slug, values);
    },
    onSuccess: async () => {
      await refreshQueries(queryClient, ['tenants']);
      toastSuccess('Saved');
    },
    onError: (e) => toastError(getErrorMessage(e, 'Save failed')),
  });

  const submitMutation = useMutation({
    mutationFn: async (values: TenantFormValues) => {
      if (!tenant) return;
      await updateTenant(tenant.slug, values);
      await tenantAdminAction(tenant.id, 'submit');
    },
    onSuccess: async () => {
      await refreshQueries(queryClient, ['tenants']);
      toastSuccess('Submitted for review');
    },
    onError: (e) => toastError(getErrorMessage(e, 'Submit failed')),
  });

  if (query.isLoading) {
    return (
      <Page>
        <div className="flex justify-center py-20">
          <Spinner size="sm" />
        </div>
      </Page>
    );
  }

  return (
    <Page narrow>
      <PageHeader
        icon={OnboardingIcon}
        eyebrow="Tenant Workspace"
        title="Onboarding"
        description={
          invited
            ? 'Complete your registration and submit for review.'
            : 'Track your invitation status and next steps.'
        }
        actions={
          tenant ? (
            <StatusBadge status={tenant.status} label={statusLabel} />
          ) : null
        }
      />
      <Panel>
        {!tenant ? (
          <p className="text-sm text-[var(--admin-muted)]">
            No tenant invitation found for your account.
          </p>
        ) : invited && isGuest ? (
          <TenantForm
            mode="edit"
            initial={toFormValues(tenant)}
            lockEmail
            submitting={saveMutation.isPending}
            submittingReview={submitMutation.isPending}
            onSubmit={(v) => saveMutation.mutate(v)}
            onSubmitForReview={(v) => submitMutation.mutate(v)}
          />
        ) : (
          <div className="space-y-3 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-muted-bg,rgba(0,0,0,0.02))] p-4 sm:p-6">
            <h2 className="text-lg font-medium">Welcome, {tenant.name}</h2>
            <p className="text-sm text-[var(--admin-muted)]">
              Tenant <strong>{tenant.displayId}</strong> is currently{' '}
              <strong>{statusLabel}</strong>.
              {tenant.status === 'pending_review'
                ? ' Our team is reviewing your submission.'
                : tenant.status === 'approved' ||
                    tenant.status === 'provisioning'
                  ? ' Provisioning is in progress.'
                  : ' Use Support if you need help.'}
            </p>
          </div>
        )}
      </Panel>
    </Page>
  );
}
