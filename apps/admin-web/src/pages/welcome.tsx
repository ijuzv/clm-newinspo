import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Spinner } from '@heroui/react';
import { useTranslation } from '@clm/language';
import {
  BuildingOffice2Icon,
  ClipboardDocumentCheckIcon,
  QueueListIcon,
  SparklesIcon,
  UserGroupIcon,
} from '@heroicons/react/24/outline';
import { fetchDashboardSummary } from '../features/dashboard/api/dashboard-api.js';
import { Page, PageHeader } from '../features/tenant-management/components/ui.js';
import { Card, ErrorPage, Select } from '../components/ui/index.js';
import { moduleIcon } from '../lib/shell/module-icons.js';
import {
  MetricCard,
  MetricGrid,
} from '../features/dashboard/dashboard-metrics.js';

const TENANT_STATUSES = [
  ['draft', 'Draft'],
  ['invited', 'Invited'],
  ['pending_review', 'Pending review'],
  ['approved', 'Approved'],
  ['provisioned', 'Provisioned'],
  ['active', 'Active'],
  ['suspended', 'Suspended'],
  ['rejected', 'Rejected'],
] as const;

type Focus = 'all' | 'tenants' | 'onboarding' | 'ops';

export function WelcomePage() {
  const { t } = useTranslation();
  const [focus, setFocus] = useState<Focus>('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const query = useQuery({
    queryKey: ['dashboard'],
    queryFn: fetchDashboardSummary,
  });

  const data = query.data;
  const by = data?.tenants.byStatus ?? {};
  const DashboardIcon = moduleIcon('HomeIcon');
  const showTenants = focus === 'all' || focus === 'tenants';
  const showOnboarding = focus === 'all' || focus === 'onboarding';
  const showOps = focus === 'all' || focus === 'ops';
  const statusRows = TENANT_STATUSES.filter(
    ([key]) => statusFilter === 'all' || key === statusFilter,
  );

  return (
    <Page>
      <PageHeader
        icon={DashboardIcon}
        eyebrow={t('controlPlane:eyebrow')}
        title={t('controlPlane:dashboard.title')}
        description={t('controlPlane:dashboard.description')}
        actions={
          <div className="ui-toolbar-end admin-page-header-filters">
            <Select
              filter
              aria-label={t('controlPlane:dashboard.focus')}
              value={focus}
              onChange={(id) => setFocus(id as Focus)}
              options={[
                { id: 'all', label: t('controlPlane:dashboard.focusAll') },
                {
                  id: 'tenants',
                  label: t('controlPlane:dashboard.focusTenants'),
                },
                {
                  id: 'onboarding',
                  label: t('controlPlane:dashboard.focusOnboarding'),
                },
                { id: 'ops', label: t('controlPlane:dashboard.focusOps') },
              ]}
            />
            {showTenants ? (
              <Select
                filter
                aria-label={t('controlPlane:dashboard.statusTitle')}
                value={statusFilter}
                onChange={setStatusFilter}
                options={[
                  {
                    id: 'all',
                    label: t('controlPlane:dashboard.statusAll'),
                  },
                  ...TENANT_STATUSES.map(([id, label]) => ({ id, label })),
                ]}
              />
            ) : null}
          </div>
        }
      />

      {query.isLoading ? (
        <div className="flex justify-center py-16">
          <Spinner size="sm" />
        </div>
      ) : query.isError ? (
        <ErrorPage
          compact
          error={query.error}
          onRetry={() => void query.refetch()}
        />
      ) : (
        <div className="ui-detail-body">
          <MetricGrid>
            {showTenants ? (
              <>
                <MetricCard
                  to="/tenants"
                  icon={BuildingOffice2Icon}
                  label={t('controlPlane:dashboard.totalTenants')}
                  value={data?.tenants.total ?? 0}
                  hint={t('controlPlane:dashboard.allOrganizations')}
                />
                <MetricCard
                  to="/tenants"
                  search={{ status: 'active' }}
                  icon={BuildingOffice2Icon}
                  tone="success"
                  label={t('controlPlane:dashboard.activeTenants')}
                  value={by.active ?? 0}
                  hint={t('controlPlane:dashboard.liveTenants')}
                />
              </>
            ) : null}
            {showOnboarding ? (
              <>
                <MetricCard
                  to="/organizations/registrations"
                  icon={ClipboardDocumentCheckIcon}
                  tone="warning"
                  label={t('controlPlane:dashboard.pendingRegistrations')}
                  value={data?.registrationsPending ?? 0}
                  hint={t('controlPlane:dashboard.pendingRegistrationsHint')}
                />
                <MetricCard
                  to="/organizations/activation"
                  icon={SparklesIcon}
                  label={t('controlPlane:dashboard.readyToActivate')}
                  value={data?.activationReady ?? 0}
                  hint={t('controlPlane:dashboard.readyToActivateHint')}
                />
              </>
            ) : null}
            {showOps ? (
              <>
                <MetricCard
                  to="/organizations/provisioning"
                  icon={QueueListIcon}
                  tone="warning"
                  label={t('controlPlane:dashboard.provisioningOpen')}
                  value={data?.provisioning.open ?? 0}
                  hint={t('controlPlane:dashboard.provisioningOpenHint')}
                />
                <MetricCard
                  to="/organizations/provisioning"
                  search={{ status: 'blocked' }}
                  icon={QueueListIcon}
                  tone="danger"
                  label={t('controlPlane:dashboard.provisioningBlocked')}
                  value={data?.provisioning.blocked ?? 0}
                  hint={t('controlPlane:dashboard.provisioningBlockedHint')}
                />
                <MetricCard
                  to="/organizations/provisioning"
                  search={{ status: 'completed' }}
                  icon={QueueListIcon}
                  tone="success"
                  label={t('controlPlane:dashboard.provisioningCompleted')}
                  value={data?.provisioning.completed ?? 0}
                />
                <MetricCard
                  to="/user-management"
                  search={{ status: 'active' }}
                  icon={UserGroupIcon}
                  label={t('controlPlane:dashboard.activeAdminUsers')}
                  value={data?.usersActive ?? 0}
                />
              </>
            ) : null}
          </MetricGrid>

          {showTenants ? (
            <Card
              title={t('controlPlane:dashboard.statusTitle')}
              description={t('controlPlane:dashboard.statusHint')}
            >
              <MetricGrid>
                {statusRows.map(([key, label]) => (
                  <MetricCard
                    key={key}
                    to="/tenants"
                    search={{ status: key }}
                    label={label}
                    value={by[key] ?? 0}
                    tone={
                      key === 'active'
                        ? 'success'
                        : key === 'rejected' || key === 'suspended'
                          ? 'danger'
                          : key === 'pending_review'
                            ? 'warning'
                            : 'default'
                    }
                  />
                ))}
              </MetricGrid>
            </Card>
          ) : null}
        </div>
      )}
    </Page>
  );
}
