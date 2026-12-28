import { Link, useNavigate, useParams } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { IconChevronLeft, Spinner } from '@heroui/react';
import { useTranslation } from '@clm/language';
import {
  fetchTenant,
  tenantAdminAction,
  toFormValues,
  updateTenant,
} from '../api/tenants-api.js';
import {
  TenantForm,
  toUpdatePayload,
  type TenantFormValues,
} from '../components/tenant-form.js';
import { Page, PageHeader, Panel, StatusBadge } from '../components/ui.js';
import { ErrorPage } from '../../../components/ui/index.js';
import { PermissionGate } from '../../../lib/permissions/permission-gate.js';
import { PERMISSIONS } from '../../../lib/permissions/constants.js';
import { usePermissions } from '../../../lib/profile/store.js';
import { getErrorMessage, refreshQueries } from '../../../lib/api.js';
import { toastError, toastSuccess } from '../../../lib/toast.js';

export function TenantEditPage() {
  const { t } = useTranslation();
  const { slug } = useParams({ strict: false }) as { slug: string };
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { isGuest, isAdmin } = usePermissions();
  const guestOnly = isGuest && !isAdmin;

  const tenantQuery = useQuery({
    queryKey: ['tenant', slug],
    queryFn: () => fetchTenant(slug),
  });

  const updateMutation = useMutation({
    mutationFn: (values: TenantFormValues) =>
      updateTenant(slug, toUpdatePayload(values)),
    onSuccess: async () => {
      await refreshQueries(queryClient, ['tenant', slug], ['tenants']);
      toastSuccess(t('tenantManagement:saved'));
      if (!guestOnly) {
        void navigate({
          to: '/tenants/$slug',
          params: { slug },
          search: { tab: 'overview' },
        });
      }
    },
    onError: (err) =>
      toastError(getErrorMessage(err, t('tenantManagement:saveFailed'))),
  });

  const submitMutation = useMutation({
    mutationFn: async (values: TenantFormValues) => {
      await updateTenant(slug, toUpdatePayload(values));
      return tenantAdminAction(tenantQuery.data!.id, 'submit');
    },
    onSuccess: async () => {
      await refreshQueries(queryClient, ['tenant', slug], ['tenants']);
      toastSuccess(
        t('tenantManagement:submittedForReview', {
          defaultValue: 'Submitted for review',
        }),
      );
    },
    onError: (err) => toastError(getErrorMessage(err)),
  });

  if (tenantQuery.isLoading) {
    return (
      <Page>
        <div className="flex justify-center py-20">
          <Spinner size="sm" />
        </div>
      </Page>
    );
  }

  if (tenantQuery.isError) {
    return (
      <Page narrow>
        <ErrorPage
          error={tenantQuery.error}
          backTo={guestOnly ? undefined : '/tenants'}
          backLabel={t('tenantManagement:backToList')}
          onRetry={() => void tenantQuery.refetch()}
        />
      </Page>
    );
  }

  if (!tenantQuery.data) {
    return (
      <Page narrow>
        <ErrorPage
          status={404}
          title="Tenant not found"
          backTo={guestOnly ? undefined : '/tenants'}
          backLabel={t('tenantManagement:backToList')}
          onRetry={() => void tenantQuery.refetch()}
        />
      </Page>
    );
  }

  const tenant = tenantQuery.data;
  const guestCanEdit = guestOnly && tenant.status === 'invited';
  const readOnly = guestOnly ? !guestCanEdit : false;

  return (
    <Page narrow>
      <PageHeader
        back={
          guestOnly ? undefined : (
            <Link
              to="/tenants/$slug"
              params={{ slug }}
              search={{ tab: 'overview' }}
              className="ui-back-link"
            >
              <IconChevronLeft width={16} height={16} aria-hidden />
              <span>{tenant.name}</span>
            </Link>
          )
        }
        title={
          guestOnly
            ? tenant.name
            : t('tenantManagement:tabs.details', {
                defaultValue: 'Edit tenant',
              })
        }
        description={
          guestOnly
            ? tenant.displayId
            : `${tenant.displayId} · ${tenant.slug}`
        }
        actions={
          <div className="admin-cta-row">
            <StatusBadge status={tenant.status} />
          </div>
        }
      />

      <PermissionGate code={PERMISSIONS.EDIT_TENANT}>
        <Panel>
          <TenantForm
            mode="edit"
            initial={toFormValues(tenant)}
            readOnly={readOnly}
            lockEmail={guestOnly}
            submitting={updateMutation.isPending}
            submittingReview={submitMutation.isPending}
            error={null}
            onSubmit={(values) => updateMutation.mutate(values)}
            onSubmitForReview={
              guestCanEdit
                ? (values) => submitMutation.mutate(values)
                : undefined
            }
            onCancel={
              guestOnly
                ? undefined
                : () =>
                    void navigate({
                      to: '/tenants/$slug',
                      params: { slug },
                      search: { tab: 'overview' },
                    })
            }
          />
        </Panel>
      </PermissionGate>
    </Page>
  );
}
