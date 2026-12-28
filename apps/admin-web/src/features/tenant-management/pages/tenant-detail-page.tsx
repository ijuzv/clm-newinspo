import { useMemo, useState } from 'react';
import { useNavigate, useParams, useSearch } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Spinner } from '@heroui/react';
import { useTranslation } from '@clm/language';
import {
  fetchTenant,
  inviteTenantById,
  tenantAdminAction,
} from '../api/tenants-api.js';
import { TenantFeaturesPanel } from '../components/tenant-features-panel.js';
import { TenantTicketsPanel } from '../components/tenant-tickets-panel.js';
import { TenantStatusOverviewPanel } from '../components/tenant-status-overview-panel.js';
import { TenantInfraTab } from '../infrastructure/tenant-infra-tab.js';
import { TenantConnectorsPanel } from '../../connectors/components/tenant-connectors-panel.js';
import {
  TenantMonitoringPanel,
  TenantCostPanel,
} from '../../tenant-monitoring/index.js';
import {
  Page,
  PageHeader,
  StatusBadge,
} from '../components/ui.js';
import {
  BackLink,
  Button,
  Dialog,
  ErrorPage,
  Tab,
} from '../../../components/ui/index.js';
import { PermissionGate } from '../../../lib/permissions/permission-gate.js';
import { PERMISSIONS } from '../../../lib/permissions/constants.js';
import { usePermissions } from '../../../lib/profile/store.js';
import { getErrorMessage, refreshQueries } from '../../../lib/api.js';
import { toastError, toastSuccess } from '../../../lib/toast.js';
import { TENANT_EDITABLE_STATUSES } from '../lib/feature-catalog.js';

const ALL_TABS = [
  'overview',
  'infra',
  'features',
  'connectors',
  'tickets',
  'monitoring',
  'costs',
] as const;
type TabId = (typeof ALL_TABS)[number];

/** Only after tenant is active. */
const ACTIVE_ONLY_TABS = new Set<TabId>(['monitoring', 'costs']);
/** Infrastructure viewable after provisioning is done. */
const INFRA_STATUSES = new Set(['provisioned', 'active']);
/** Features editable after registration is approved. */
const FEATURES_STATUSES = new Set(['approved', 'provisioned', 'active']);
/** Connectors sync after the tenant DB exists. */
const CONNECTORS_STATUSES = new Set(['provisioned', 'active']);

const MONITORING_TABS: TabId[] = ['overview', 'infra', 'tickets', 'monitoring'];

function parseTab(tab: unknown, allowed: readonly TabId[]): TabId {
  return allowed.includes(tab as TabId) ? (tab as TabId) : allowed[0];
}

export function TenantDetailPage() {
  const { t } = useTranslation();
  const { slug } = useParams({ strict: false }) as { slug: string };
  const search = useSearch({ strict: false });
  const { isMonitoring, isAdmin, isGuest } = usePermissions();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const guestOnly = isGuest && !isAdmin;
  const [activateOpen, setActivateOpen] = useState(false);

  const tenantQuery = useQuery({
    queryKey: ['tenant', slug],
    queryFn: () => fetchTenant(slug),
  });

  const tenantStatus = tenantQuery.data?.status;
  const tenantActive = tenantStatus === 'active';
  const tenantEditable = TENANT_EDITABLE_STATUSES.has(tenantStatus ?? '');
  const featuresAllowed = FEATURES_STATUSES.has(tenantStatus ?? '');
  const infraAllowed = INFRA_STATUSES.has(tenantStatus ?? '');
  const connectorsAllowed = CONNECTORS_STATUSES.has(tenantStatus ?? '');
  const baseTabs = isMonitoring && !isAdmin ? MONITORING_TABS : ALL_TABS;
  const allowedTabs = useMemo(
    () =>
      baseTabs.filter((id) => {
        if (ACTIVE_ONLY_TABS.has(id) && !tenantActive) return false;
        if (id === 'infra' && !infraAllowed) return false;
        if (id === 'features' && !featuresAllowed) return false;
        if (id === 'connectors' && !connectorsAllowed) return false;
        return true;
      }) as TabId[],
    [baseTabs, tenantActive, infraAllowed, featuresAllowed, connectorsAllowed],
  );
  const activeTab = parseTab(search.tab, allowedTabs);

  const inviteMutation = useMutation({
    mutationFn: () => inviteTenantById(tenantQuery.data!.id),
    onSuccess: async () => {
      await refreshQueries(queryClient, ['tenant', slug], ['tenants']);
      toastSuccess(t('tenantManagement:inviteSentTitle'));
    },
    onError: (err) =>
      toastError(getErrorMessage(err, t('tenantManagement:inviteFailed'))),
  });

  const activateMutation = useMutation({
    mutationFn: () => tenantAdminAction(tenantQuery.data!.id, 'activate'),
    onSuccess: async () => {
      setActivateOpen(false);
      await refreshQueries(
        queryClient,
        ['tenant', slug],
        ['tenants'],
        ['tenants-activation'],
      );
      toastSuccess(t('organizationOnboarding:activationStatus.activated'));
    },
    onError: (err) => toastError(getErrorMessage(err)),
  });

  const tabItems = useMemo(
    () =>
      allowedTabs.map((id) => ({
        id,
        label:
          id === 'overview'
            ? 'Overview'
            : id === 'infra'
              ? 'Infrastructure'
              : id === 'features'
                ? 'Features'
                : id === 'connectors'
                  ? 'Connectors'
                  : id === 'tickets'
                    ? 'Tickets'
                    : id === 'monitoring'
                      ? 'Operational Health'
                      : 'AWS Costs',
      })),
    [allowedTabs],
  );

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
          backTo="/tenants"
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
          backTo="/tenants"
          backLabel={t('tenantManagement:backToList')}
          onRetry={() => void tenantQuery.refetch()}
        />
      </Page>
    );
  }

  const tenant = tenantQuery.data;
  const statusLabel = t(`tenantManagement:statuses.${tenant.status}`, {
    defaultValue: tenant.status,
  });
  const pendingSync = Boolean(tenant.entitlementsPendingSync);
  const featureNames = (tenant.features ?? []).map((f) => ({
    id: f.id,
    name: f.name,
  }));

  return (
    <Page>
      <PageHeader
        back={
          <BackLink to="/tenants" label={t('tenantManagement:backToList')} />
        }
        title={tenant.name}
        description={
          [tenant.displayId, tenant.domain, tenant.regionName]
            .filter(Boolean)
            .join(' · ') || undefined
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={tenant.status} label={statusLabel} />
            {!guestOnly && tenantEditable ? (
              <PermissionGate codes={[PERMISSIONS.EDIT_TENANT]}>
                <Button
                  size="sm"
                  variant="secondary"
                  onPress={() =>
                    void navigate({
                      to: '/tenants/$slug/edit',
                      params: { slug },
                    })
                  }
                >
                  {t('tenantManagement:tabs.details', {
                    defaultValue: 'Edit',
                  })}
                </Button>
              </PermissionGate>
            ) : null}
            {!guestOnly &&
            (tenant.status === 'draft' || tenant.status === 'invited') ? (
              <PermissionGate
                codes={[PERMISSIONS.EDIT_TENANT, PERMISSIONS.CREATE_TENANT]}
              >
                <Button
                  size="sm"
                  isDisabled={inviteMutation.isPending}
                  isPending={inviteMutation.isPending}
                  onPress={() => inviteMutation.mutate()}
                >
                  {inviteMutation.isPending
                    ? t('tenantManagement:inviteSending')
                    : t('tenantManagement:sendInvite')}
                </Button>
              </PermissionGate>
            ) : null}
            {!guestOnly && tenant.status === 'provisioned' ? (
              <PermissionGate codes={[PERMISSIONS.ACTIVATE_TENANT]}>
                <Button
                  size="sm"
                  tone="success"
                  isDisabled={activateMutation.isPending}
                  onPress={() => setActivateOpen(true)}
                >
                  {t('organizationOnboarding:actions.activate')}
                </Button>
              </PermissionGate>
            ) : null}
          </div>
        }
      />

      <Tab
        aria-label="Tenant sections"
        className="mb-2 flex-wrap"
        value={activeTab}
        items={tabItems}
        onChange={(id) =>
          void navigate({
            to: '/tenants/$slug',
            params: { slug },
            search: (prev) => ({ ...prev, tab: id }),
          })
        }
      />

      <div className="ui-detail-body">
        {activeTab === 'overview' ? (
          <TenantStatusOverviewPanel slug={slug} tenant={tenant} />
        ) : null}
        {activeTab === 'infra' ? (
          <TenantInfraTab slug={slug} tenantName={tenant.name} />
        ) : null}
        {activeTab === 'features' ? (
          <TenantFeaturesPanel
            tenantId={tenant.id}
            tenantName={tenant.name}
            slug={slug}
          />
        ) : null}
        {activeTab === 'connectors' ? (
          <PermissionGate codes={[PERMISSIONS.MANAGE_CONNECTORS]}>
            <TenantConnectorsPanel
              tenantId={tenant.id}
              tenantName={tenant.name}
            />
          </PermissionGate>
        ) : null}
        {activeTab === 'tickets' ? (
          <TenantTicketsPanel
            tenantId={tenant.id}
            slug={slug}
            sub={typeof search.sub === 'string' ? search.sub : undefined}
            onSubChange={(sub) =>
              void navigate({
                to: '/tenants/$slug',
                params: { slug },
                search: { tab: 'tickets', sub },
              })
            }
          />
        ) : null}
        {activeTab === 'monitoring' ? (
          <TenantMonitoringPanel slug={slug} />
        ) : null}
        {activeTab === 'costs' ? <TenantCostPanel slug={slug} /> : null}
      </div>

      <Dialog
        open={activateOpen}
        onOpenChange={setActivateOpen}
        title={
          pendingSync
            ? t('tenantManagement:activate.syncRequiredTitle')
            : t('tenantManagement:activate.confirmTitle')
        }
        description={
          pendingSync
            ? t('tenantManagement:activate.syncRequiredBody')
            : t('tenantManagement:activate.confirmBody')
        }
        hideConfirm={pendingSync}
        confirmLabel={t('organizationOnboarding:actions.activate')}
        cancelLabel={t('tenantManagement:cancel')}
        confirmTone="success"
        confirming={activateMutation.isPending}
        onConfirm={() => activateMutation.mutate()}
        size="md"
      >
        {!pendingSync && featureNames.length > 0 ? (
          <div className="space-y-2">
            <p className="text-sm font-medium">
              {t('tenantManagement:activate.featuresHeading')}
            </p>
            <ul className="list-disc pl-5 text-sm text-[var(--ui-fg-muted)]">
              {featureNames.map((f) => (
                <li key={f.id}>{f.name}</li>
              ))}
            </ul>
          </div>
        ) : null}
      </Dialog>
    </Page>
  );
}
