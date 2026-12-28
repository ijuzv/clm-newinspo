import { useMemo, useState } from 'react';
import { useParams } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Spinner } from '@heroui/react';
import { useTranslation } from '@clm/language';
import {
  fetchFeatureCatalog,
  fetchRegistrationReview,
  tenantAdminAction,
} from '../../tenant-management/api/tenants-api.js';
import { EntitlementsPicker } from '../../tenant-management/components/entitlements-picker.js';
import {
  BackLink,
  Button,
  Card,
  Dialog,
  ErrorPage,
  TextArea,
} from '../../../components/ui/index.js';
import {
  Page,
  PageHeader,
  StatusBadge,
} from '../../tenant-management/components/ui.js';
import { PermissionGate } from '../../../lib/permissions/permission-gate.js';
import { PERMISSIONS } from '../../../lib/permissions/constants.js';
import { getErrorMessage, refreshQueries } from '../../../lib/api.js';
import { toastError, toastSuccess } from '../../../lib/toast.js';
import { formatStatusLabel } from '../../../lib/format-status.js';

export function RegistrationReviewDetailPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { registrationId } = useParams({ strict: false }) as {
    registrationId: string;
  };
  const [rejectOpen, setRejectOpen] = useState(false);
  const [approveOpen, setApproveOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [featureIds, setFeatureIds] = useState<string[]>([]);
  const [moduleIds, setModuleIds] = useState<string[]>([]);
  const [entitlementsTouched, setEntitlementsTouched] = useState(false);

  const query = useQuery({
    queryKey: ['registration', registrationId],
    queryFn: () => fetchRegistrationReview(registrationId),
  });

  const catalogQuery = useQuery({
    queryKey: ['feature-catalog'],
    queryFn: fetchFeatureCatalog,
  });

  const catalog = catalogQuery.data ?? [];

  const seeded = useMemo(() => {
    if (!query.data || !catalog.length || entitlementsTouched) return null;
    const settings = catalog.find((f) => f.code === 'settings');
    const vendor = catalog.find((f) => f.code === 'vendor');
    const customization = catalog.find((f) => f.code === 'customization');
    const fIds = new Set(query.data.features?.map((f) => f.id) ?? []);
    const mIds = new Set(query.data.modules?.map((m) => m.id) ?? []);
    if (settings) {
      fIds.add(settings.id);
      for (const m of settings.modules) {
        if (!m.isAddon) mIds.add(m.id);
      }
    }
    if (vendor) {
      fIds.add(vendor.id);
      for (const m of vendor.modules) {
        if (m.code === 'vendor_management') mIds.add(m.id);
      }
    }
    if (customization) {
      fIds.add(customization.id);
      // form starts off (toggleable); workflow + notification locked on
      for (const m of customization.modules) {
        if (
          m.code === 'workflow_builder' ||
          m.code === 'notification_builder'
        ) {
          mIds.add(m.id);
        } else if (m.code === 'form_builder') {
          mIds.delete(m.id);
        }
      }
    }
    return { featureIds: [...fIds], moduleIds: [...mIds] };
  }, [query.data, catalog, entitlementsTouched]);

  const selectedFeatureIds = new Set(
    entitlementsTouched ? featureIds : (seeded?.featureIds ?? featureIds),
  );
  const selectedModuleIds = new Set(
    entitlementsTouched ? moduleIds : (seeded?.moduleIds ?? moduleIds),
  );

  const hasProductFeature = catalog.some(
    (f) =>
      f.code !== 'settings' &&
      f.code !== 'vendor' &&
      f.code !== 'customization' &&
      selectedFeatureIds.has(f.id),
  );
  const canApprove =
    hasProductFeature &&
    selectedFeatureIds.size > 0 &&
    selectedModuleIds.size > 0;

  const selectedSummary = useMemo(() => {
    const features = catalog.filter((f) => selectedFeatureIds.has(f.id));
    return features.map((f) => {
      const modules = f.modules.filter((m) => selectedModuleIds.has(m.id));
      return { feature: f, modules };
    });
  }, [catalog, selectedFeatureIds, selectedModuleIds]);

  const statusMutation = useMutation({
    mutationFn: (payload: { type: 'approve' | 'reject'; reason?: string }) =>
      tenantAdminAction(registrationId, payload.type, {
        reason: payload.reason,
        featureIds: [...selectedFeatureIds],
        moduleIds: [...selectedModuleIds],
      }),
    onSuccess: async (_data, payload) => {
      await refreshQueries(
        queryClient,
        ['registration', registrationId],
        ['registrations'],
        ['provisionings'],
        ['tenants'],
      );
      toastSuccess(
        payload.type === 'approve'
          ? t('organizationOnboarding:registrationStatus.approved')
          : t('organizationOnboarding:registrationStatus.rejected'),
      );
      setRejectOpen(false);
      setApproveOpen(false);
      setRejectReason('');
    },
    onError: (err) =>
      toastError(getErrorMessage(err, t('controlPlane:loadFailed'))),
  });

  if (query.isLoading || catalogQuery.isLoading) {
    return (
      <Page>
        <div className="flex justify-center py-20">
          <Spinner size="sm" />
        </div>
      </Page>
    );
  }

  if (query.isError || !query.data) {
    return (
      <Page narrow>
        <ErrorPage
          error={query.error}
          status={query.data ? undefined : 404}
          title={query.data ? undefined : 'Registration not found'}
          backTo="/organizations/registrations"
          backLabel={t('organizationOnboarding:registrationReview.title')}
          onRetry={() => void query.refetch()}
        />
      </Page>
    );
  }

  const reg = query.data;
  const canAct = reg.status === 'pending_review';
  const pending = statusMutation.isPending;

  return (
    <Page>
      <PageHeader
        back={
          <BackLink
            to="/organizations/registrations"
            label={t('organizationOnboarding:registrationReview.title')}
          />
        }
        title={reg.name}
        description={`${reg.displayId} · ${reg.slug}`}
        actions={
          canAct ? (
            <PermissionGate codes={[PERMISSIONS.APPROVE_REGISTRATION]}>
              <div className="admin-cta-row">
                <Button
                  size="sm"
                  variant="danger"
                  isDisabled={pending}
                  onPress={() => setRejectOpen(true)}
                >
                  {t('organizationOnboarding:actions.reject')}
                </Button>
                <Button
                  size="sm"
                  tone="success"
                  isDisabled={pending || !canApprove}
                  onPress={() => setApproveOpen(true)}
                >
                  {t('organizationOnboarding:actions.approve')}
                </Button>
              </div>
            </PermissionGate>
          ) : (
            <StatusBadge status={reg.status} />
          )
        }
      />

      <div className="ui-detail-body space-y-4">
        <div className="grid gap-4 lg:grid-cols-2">
          <Card title="Organization & Onboarding Details">
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs text-[var(--admin-muted)]">Organization Name</dt>
                <dd className="font-medium">{reg.name}</dd>
              </div>
              <div>
                <dt className="text-xs text-[var(--admin-muted)]">Identifier / Slug</dt>
                <dd className="font-mono text-xs text-neutral-600 dark:text-neutral-400">
                  {reg.displayId} · {reg.slug}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-xs text-[var(--admin-muted)]">Contact Email</dt>
                <dd className="truncate" title={reg.email}>
                  {reg.email}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[var(--admin-muted)]">Client Custom Domain</dt>
                <dd>
                  {reg.domain ? (
                    <span className="inline-flex items-center gap-1 rounded bg-blue-50 px-2 py-0.5 font-mono text-xs font-medium text-blue-700 dark:bg-blue-900/30 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                      {reg.domain}
                    </span>
                  ) : (
                    <span className="text-[var(--admin-muted)]">—</span>
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[var(--admin-muted)]">Region</dt>
                <dd>{reg.regionName} ({reg.regionCode || 'ap-southeast-2'})</dd>
              </div>
              <div>
                <dt className="text-xs text-[var(--admin-muted)]">Licensed Seats & Storage</dt>
                <dd className="font-medium">
                  {reg.userSeats} users · {reg.blobStorageGb} GB
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[var(--admin-muted)]">Expected Users</dt>
                <dd>
                  {reg.expectedUserCount != null
                    ? `${reg.expectedUserCount} expected users`
                    : '—'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[var(--admin-muted)]">Terms & Conditions</dt>
                <dd>
                  {reg.termsAcceptedAt ? (
                    <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium text-xs">
                      ✓ Accepted ({new Date(reg.termsAcceptedAt).toLocaleDateString()})
                    </span>
                  ) : (
                    <span className="text-amber-600 dark:text-amber-400 text-xs">
                      Pending acceptance
                    </span>
                  )}
                </dd>
              </div>
              <div className="sm:col-span-2 border-t border-[var(--admin-border)] pt-2">
                <dt className="text-xs text-[var(--admin-muted)]">What They Want (Description)</dt>
                <dd className="mt-0.5 whitespace-pre-wrap text-neutral-800 dark:text-neutral-200">
                  {reg.description || '—'}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs text-[var(--admin-muted)]">Business / Use Case</dt>
                <dd className="mt-0.5 whitespace-pre-wrap text-neutral-800 dark:text-neutral-200">
                  {reg.businessUseCase || '—'}
                </dd>
              </div>
              {reg.rejectionReason ? (
                <div className="sm:col-span-2 rounded border border-rose-200 bg-rose-50 p-2 text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
                  <dt className="text-xs font-semibold">Previous Rejection Reason</dt>
                  <dd className="mt-0.5">{reg.rejectionReason}</dd>
                </div>
              ) : null}
            </dl>
          </Card>

          <Card title="Status history">
            <ul className="space-y-2 text-sm">
              {(reg.statusHistory ?? []).map((h) => (
                <li
                  key={h.id}
                  className="border-b border-[var(--admin-border)] pb-2"
                >
                  <div className="font-medium">
                    {formatStatusLabel(h.fromStatus) || '—'} →{' '}
                    {formatStatusLabel(h.toStatus)}
                  </div>
                  <div className="text-xs text-[var(--admin-muted)]">
                    {new Date(h.actedAt).toLocaleString()}
                    {h.reason ? ` · ${h.reason}` : ''}
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        </div>

        {canAct ? (
          <Card title="Features & modules">
            <p className="mb-3 text-sm text-[var(--admin-muted)]">
              Settings, Vendor, and Customization are always included. Under
              Vendor only Feedback is optional; under Customization only
              Workflow and Notifications are optional.
            </p>
            {!hasProductFeature ? (
              <p className="mb-3 text-sm font-medium text-red-600" role="alert">
                Select at least one other product feature before approving.
              </p>
            ) : null}
            <EntitlementsPicker
              catalog={catalog}
              selectedFeatureIds={selectedFeatureIds}
              selectedModuleIds={selectedModuleIds}
              disabled={pending}
              onChange={({ featureIds: f, moduleIds: m }) => {
                setEntitlementsTouched(true);
                setFeatureIds(f);
                setModuleIds(m);
              }}
            />
          </Card>
        ) : null}
      </div>

      <Dialog
        open={approveOpen}
        onOpenChange={setApproveOpen}
        title="Approve registration?"
        description="Verify client-submitted details and licensed entitlements. Upon approval, this registration moves to the DevOps queue for infrastructure provisioning."
        confirmLabel="Approve & Send to DevOps"
        confirmTone="success"
        confirming={pending}
        confirmDisabled={!canApprove}
        onConfirm={() => {
          if (!canApprove) return;
          statusMutation.mutate(
            { type: 'approve' },
            { onSuccess: () => setApproveOpen(false) },
          );
        }}
      >
        <div className="space-y-3">
          <div className="rounded-md border border-[var(--admin-border)] bg-[var(--admin-muted-bg,rgba(0,0,0,0.02))] p-3 text-xs space-y-1.5">
            <div className="flex justify-between">
              <span className="text-[var(--admin-muted)]">Organization:</span>
              <span className="font-semibold text-neutral-900 dark:text-neutral-100">{reg.name}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--admin-muted)]">Domain:</span>
              <span className="font-mono font-medium text-blue-600 dark:text-blue-400">{reg.domain || '—'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--admin-muted)]">Region & Scale:</span>
              <span>{reg.regionName} · {reg.userSeats} seats · {reg.blobStorageGb} GB</span>
            </div>
            {reg.expectedUserCount != null ? (
              <div className="flex justify-between">
                <span className="text-[var(--admin-muted)]">Expected Users:</span>
                <span>{reg.expectedUserCount} users</span>
              </div>
            ) : null}
          </div>

          <div className="max-h-56 overflow-y-auto rounded-md border border-[var(--admin-border)] p-3">
            <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[var(--admin-muted)]">
              Entitlements to Provision ({selectedSummary.length})
            </h4>
            <ul className="space-y-3 text-sm">
              {selectedSummary.map(({ feature, modules }) => (
                <li key={feature.id}>
                  <p className="font-medium">{feature.name}</p>
                  {modules.length ? (
                    <ul className="mt-1 list-disc pl-5 text-[var(--admin-muted)]">
                      {modules.map((m) => (
                      <li key={m.id}>
                        {m.isAddon ? `Add-on: ${m.name}` : m.name}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-[var(--admin-muted)]">
                    No modules selected
                  </p>
                )}
              </li>
            ))}
          </ul>
        </div>
        </div>
        {!hasProductFeature ? (
          <p className="mt-3 text-sm font-medium text-red-600" role="alert">
            Select at least one other product feature to approve.
          </p>
        ) : null}
      </Dialog>

      <Dialog
        open={rejectOpen}
        onOpenChange={setRejectOpen}
        title="Reject registration"
        description="Provide a reason. The tenant will be emailed."
        confirmLabel="Reject"
        confirmTone="danger"
        confirming={pending}
        confirmDisabled={!rejectReason.trim()}
        onConfirm={() =>
          statusMutation.mutate({
            type: 'reject',
            reason: rejectReason.trim(),
          })
        }
      >
        <TextArea
          id="reject-reason"
          label="Reason"
          required
          rows={4}
          value={rejectReason}
          onChange={setRejectReason}
        />
      </Dialog>
    </Page>
  );
}
