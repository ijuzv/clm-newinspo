import { useMemo, useState } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Button } from '@heroui/react';
import {
  ArrowPathIcon,
  BanknotesIcon,
  BuildingOfficeIcon,
  CircleStackIcon,
  ClipboardDocumentCheckIcon,
  ClipboardDocumentListIcon,
  ExclamationTriangleIcon,
  FolderOpenIcon,
  Squares2X2Icon,
  UsersIcon,
} from '@heroicons/react/24/outline';
import { useTranslation } from '@clm/language';
import { GreetingHeader } from '../../../components/layout/greeting-header.js';
import { Page, PageBody } from '../../../components/layout/page.js';
import { SegmentTabs } from '../../../components/segment-tabs.js';
import { usePermissions, RFP_TAB_PERMISSIONS } from '../../../lib/permissions/index.js';
import { useProfileStore } from '../../../lib/profile/store.js';
import { resolveModulePath } from '../../../lib/shell/module-path.js';
import { useFinanceList } from '../../contract-finance/api/queries.js';
import { useRfpList } from '../../rfp-management/api/queries.js';
import { useProposalList } from '../../proposals/api/queries.js';
import { preferredRfpListTab } from '../../rfp-management/lib/rfp-list-tabs.js';
import { useVendorFeedbackDashboard } from '../../vendor-feedback/api/queries.js';
import { fetchDashboardOverview } from '../api/queries.js';
import type { DashboardRangeDays } from '../api/types.js';
import {
  DashboardDonut,
  DashboardGroupedBar,
  DashboardHBar,
  DashboardLine,
} from './dashboard-charts.js';
import {
  ChartPanel,
  DashboardRangeSelect,
  MetricTile,
} from './dashboard-shell.js';
import { CapacityPanel } from './capacity-panel.js';
import { OverviewPanel } from './overview-panel.js';
import {
  formatCompact,
  formatDate,
  SimpleTable,
  StatusPill,
} from './dashboard-widgets.js';

const CONTRACT_REPOSITORY_PATH = '/contract-repository';
const DEFAULT_RANGE: DashboardRangeDays = 30;

type AdminTabId =
  | 'overall'
  | 'capacity'
  | 'repository'
  | 'lifecycle'
  | 'procurement'
  | 'finance';

const ADMIN_TABS: { id: AdminTabId; icon: typeof Squares2X2Icon }[] = [
  { id: 'overall', icon: Squares2X2Icon },
  { id: 'repository', icon: FolderOpenIcon },
  { id: 'lifecycle', icon: ClipboardDocumentListIcon },
  { id: 'procurement', icon: ClipboardDocumentCheckIcon },
  { id: 'finance', icon: BanknotesIcon },
  { id: 'capacity', icon: CircleStackIcon },
];

/** Admin overview dashboard + tenant capacity tiles from profile. */
export function AdminDashboard() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { navigation, can } = usePermissions();
  const capacity = useProfileStore((s) => s.capacity);
  const [days, setDays] = useState<DashboardRangeDays>(DEFAULT_RANGE);
  const [activeTab, setActiveTab] = useState<AdminTabId>('overall');
  const locale = i18n.language;

  const tabItems = useMemo(
    () =>
      ADMIN_TABS.map(({ id, icon: Icon }) => ({
        id,
        label: t(`dashboard:sections.${id}`),
        hint: t(`dashboard:sections.${id}Hint`),
        icon: <Icon aria-hidden />,
      })),
    [t],
  );

  const canViewContractRepository = useMemo(() => {
    return navigation.some((feature) =>
      feature.modules.some((mod) => {
        const path = resolveModulePath(mod.pageUrl, mod.code);
        return (
          path === CONTRACT_REPOSITORY_PATH ||
          path.startsWith(`${CONTRACT_REPOSITORY_PATH}/`) ||
          path === '/contracts-repository' ||
          path.startsWith('/contracts-repository/')
        );
      }),
    );
  }, [navigation]);

  const query = useQuery({
    queryKey: ['dashboard', 'overview', days],
    queryFn: () => fetchDashboardOverview(days),
    placeholderData: keepPreviousData,
  });
  const secondaryReady = query.isSuccess || query.isError;
  const rfpTab = preferredRfpListTab(can, RFP_TAB_PERMISSIONS);
  const rfps = useRfpList(
    {
      tabType: rfpTab ? RFP_TAB_PERMISSIONS[rfpTab] : '',
      limit: 100,
      offset: 1,
    },
    secondaryReady && !!rfpTab,
  );
  const proposals = useProposalList(undefined, secondaryReady, false);
  const proposalRows = proposals.data?.proposals ?? [];
  const finance = useFinanceList(secondaryReady);
  const feedback = useVendorFeedbackDashboard(secondaryReady);

  const data = query.data;
  const kpis = data?.kpis;
  const repo = data?.repository;

  const storage = capacity?.storage;
  const users = capacity?.users;

  const rfpStatus = useMemo(() => {
    const map = new Map<string, number>();
    for (const row of rfps.data?.items ?? []) {
      map.set(row.status, (map.get(row.status) ?? 0) + 1);
    }
    return [...map.entries()].map(([name, value]) => ({
      name: t(`dashboard:rfpStatus.${name}`, { defaultValue: name.replace(/_/g, ' ') }),
      value,
    }));
  }, [rfps.data, t]);

  const proposalStatus = useMemo(() => {
    const map = new Map<string, number>();
    for (const row of proposalRows) {
      map.set(row.status ?? 'draft', (map.get(row.status ?? 'draft') ?? 0) + 1);
    }
    return [...map.entries()].map(([name, value]) => ({
      name: t(`dashboard:proposalStatus.${name}`, {
        defaultValue: name.replace(/_/g, ' '),
      }),
      value,
    }));
  }, [proposalRows, t]);

  const financeChart = useMemo(() => {
    const rows = (finance.data ?? []).slice(0, 6);
    return {
      categories: rows.map((r) => r.reference),
      series: [
        { name: t('dashboard:finance.budget'), data: rows.map((r) => r.budgetAmount) },
        { name: t('dashboard:finance.committed'), data: rows.map((r) => r.committedAmount) },
        { name: t('dashboard:finance.invoiced'), data: rows.map((r) => r.invoicedAmount) },
        { name: t('dashboard:finance.paid'), data: rows.map((r) => r.paidAmount) },
      ],
    };
  }, [finance.data, t]);

  const pulseRows = useMemo(() => {
    const pulse = feedback.data?.pulse;
    if (!pulse) return [];
    return [
      { name: t('dashboard:pulse.positive'), value: pulse.positive },
      { name: t('dashboard:pulse.neutral'), value: pulse.neutral },
      { name: t('dashboard:pulse.negative'), value: pulse.negative },
      { name: t('dashboard:pulse.needsReview'), value: pulse.needsReview },
    ];
  }, [feedback.data, t]);

  const financeTotals = useMemo(() => {
    const rows = finance.data ?? [];
    const budget = rows.reduce((s, r) => s + r.budgetAmount, 0);
    const committed = rows.reduce((s, r) => s + r.committedAmount, 0);
    const invoiced = rows.reduce((s, r) => s + r.invoicedAmount, 0);
    const paid = rows.reduce((s, r) => s + r.paidAmount, 0);
    return {
      count: rows.length,
      budget,
      committed,
      invoiced,
      paid,
      remaining: Math.max(0, committed - paid),
    };
  }, [finance.data]);

  const proposalsByRfp = useMemo(() => {
    const map = new Map<string, number>();
    for (const row of proposalRows) {
      const key =
        row.rfpSubmissions?.rfpNumber || row.rfpSubmissions?.rfpName || 'RFP';
      map.set(key, (map.get(key) ?? 0) + 1);
    }
    return [...map.entries()]
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 8);
  }, [proposalRows]);

  const overallFeature = useMemo(() => {
    const apiRows = data?.overall?.byFeature ?? [];
    return [
      ...apiRows.map((r) => ({
        name: t(`dashboard:overall.${r.label}`, { defaultValue: r.label }),
        value: r.count,
      })),
      {
        name: t('dashboard:overall.procurement'),
        value: (rfps.data?.items?.length ?? 0) + proposalRows.length,
      },
      {
        name: t('dashboard:overall.finance'),
        value: financeTotals.count,
      },
    ];
  }, [data?.overall, financeTotals.count, proposalRows.length, rfps.data, t]);

  return (
    <Page
      width="wide"
      className="clm-page--viewport clm-dashboard-page flex min-h-0 flex-1 flex-col overflow-hidden"
    >
      <PageBody className="clm-page-body--scroll scrollbar-none min-h-0 flex-1 overflow-y-auto pb-6">
        <div className="clm-dashboard-sticky">
          <GreetingHeader
            actions={
              <div className="flex w-full flex-col items-stretch gap-2 sm:w-auto sm:flex-row sm:items-center">
                {query.isFetching ? (
                  <span className="inline-flex items-center gap-1.5 text-xs text-brand-ink/50">
                    <ArrowPathIcon
                      className="size-3.5 animate-spin"
                      aria-hidden
                    />
                    {t('dashboard:updating')}
                  </span>
                ) : null}
                {activeTab !== 'capacity' ? (
                  <DashboardRangeSelect
                    value={days}
                    onChange={setDays}
                    disabled={query.isLoading && !data}
                  />
                ) : null}
              </div>
            }
          />
          {data && kpis && repo ? (
            <SegmentTabs
              items={tabItems}
              value={activeTab}
              onChange={setActiveTab}
              aria-label={t('dashboard:description')}
              className="mb-0"
            />
          ) : null}
        </div>

        {query.isError || !data || !kpis || !repo ? (
          query.isLoading ? null : (
            <p className="text-danger text-sm">{t('dashboard:loadFailed')}</p>
          )
        ) : (
          <div
            className={
              query.isFetching ? 'opacity-90 transition-opacity' : undefined
            }
          >
            {activeTab === 'overall' ? (
              <OverviewPanel
                data={data}
                repo={repo}
                rfpItems={rfps.data?.items ?? []}
                overallFeature={overallFeature}
                locale={locale}
              />
            ) : null}

            {activeTab === 'capacity' ? (
              <div>
                <div className="grid gap-4 xl:grid-cols-2 xl:gap-5">
                  <CapacityPanel
                    tone="storage"
                    icon={CircleStackIcon}
                    title={t('dashboard:capacity.storage')}
                    hint={t('dashboard:capacity.storageHint')}
                    total={storage?.total ?? 0}
                    used={storage?.used ?? 0}
                    available={storage?.available ?? 0}
                    unit={t('dashboard:capacity.gb')}
                  />
                  <CapacityPanel
                    tone="users"
                    icon={UsersIcon}
                    title={t('dashboard:capacity.users')}
                    hint={t('dashboard:capacity.usersHint')}
                    total={users?.total ?? 0}
                    used={users?.used ?? 0}
                    available={users?.available ?? 0}
                  />
                </div>
              </div>
            ) : null}

            {activeTab === 'repository' ? (
              <div>
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs text-brand-ink/50">
                    {t('dashboard:showingRange', { range: t(`dashboard:range${days}`) })}
                  </p>
                  {canViewContractRepository ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      className="cursor-pointer rounded-lg"
                      onPress={() => void navigate({ to: CONTRACT_REPOSITORY_PATH })}
                    >
                      {t('dashboard:viewAll')}
                    </Button>
                  ) : null}
                </div>

                <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  <MetricTile
                    icon={FolderOpenIcon}
                    tone="info"
                    label={t('dashboard:repo.total')}
                    value={repo.total}
                    explain={t('dashboard:repo.totalHint')}
                  />
                  <MetricTile
                    icon={ClipboardDocumentCheckIcon}
                    tone="success"
                    label={t('dashboard:repo.active')}
                    value={repo.active}
                    explain={t('dashboard:explain.repoActive')}
                  />
                  <MetricTile
                    icon={ExclamationTriangleIcon}
                    tone="danger"
                    label={t('dashboard:repo.expired')}
                    value={repo.expired}
                    explain={t('dashboard:explain.repoExpired')}
                  />
                  <MetricTile
                    icon={ExclamationTriangleIcon}
                    tone="warning"
                    label={t('dashboard:repo.endingSoon')}
                    value={repo.endingSoon}
                    explain={t('dashboard:explain.repoEndingSoon')}
                  />
                  <MetricTile
                    icon={BanknotesIcon}
                    label={t('dashboard:repo.value')}
                    value={formatCompact(repo.totalValue, locale)}
                    explain={t('dashboard:explain.repoValue')}
                  />
                  <MetricTile
                    icon={BanknotesIcon}
                    label={t('dashboard:repo.avgValue')}
                    value={formatCompact(repo.avgValue, locale)}
                    explain={t('dashboard:explain.repoAvgValue')}
                  />
                  <MetricTile
                    icon={UsersIcon}
                    label={t('dashboard:repo.vendors')}
                    value={repo.vendorCount}
                    explain={t('dashboard:explain.repoVendors')}
                  />
                  <MetricTile
                    icon={BuildingOfficeIcon}
                    label={t('dashboard:repo.departments')}
                    value={repo.departmentCount}
                    hint={t('dashboard:repo.upcomingHint', { count: repo.upcoming })}
                    explain={t('dashboard:explain.repoDepartments')}
                  />
                </div>

                <div className="grid gap-4 xl:grid-cols-2">
                  <ChartPanel
                    title={t('dashboard:repo.status')}
                    hint={t('dashboard:explain.repoStatus')}
                  >
                    <DashboardDonut
                      rows={repo.status.map((r) => ({
                        name: t(`dashboard:repoStatus.${r.label}`, {
                          defaultValue: r.label.replace(/_/g, ' '),
                        }),
                        value: r.count,
                      }))}
                      empty={t('dashboard:empty')}
                    />
                  </ChartPanel>
                  <ChartPanel
                    title={t('dashboard:repo.monthly')}
                    hint={t('dashboard:explain.repoMonthly')}
                  >
                    <DashboardLine
                      categories={repo.monthly.map((m) => m.month)}
                      series={[
                        {
                          name: t('dashboard:repo.monthlyCount'),
                          data: repo.monthly.map((m) => m.count),
                        },
                        {
                          name: t('dashboard:repo.monthlyValue'),
                          data: repo.monthly.map((m) => m.value),
                        },
                      ]}
                      empty={t('dashboard:empty')}
                    />
                  </ChartPanel>
                  <ChartPanel
                    title={t('dashboard:repo.byVendor')}
                    hint={t('dashboard:explain.repoByVendor')}
                  >
                    <DashboardHBar
                      rows={repo.byVendorValue.map((r) => ({
                        name: r.label,
                        value: r.value,
                      }))}
                      empty={t('dashboard:empty')}
                      valueLabel={(v) => formatCompact(v, locale)}
                    />
                  </ChartPanel>
                  <ChartPanel
                    title={t('dashboard:repo.byDepartment')}
                    hint={t('dashboard:explain.repoByDepartment')}
                  >
                    <DashboardHBar
                      rows={repo.byDepartment.map((r) => ({
                        name: r.label,
                        value: r.count,
                      }))}
                      empty={t('dashboard:empty')}
                    />
                  </ChartPanel>
                  <ChartPanel
                    title={t('dashboard:repo.byVendorCount')}
                    hint={t('dashboard:explain.repoByVendorCount')}
                  >
                    <DashboardHBar
                      rows={(repo.byVendorCount ?? []).map((r) => ({
                        name: r.label,
                        value: r.count,
                      }))}
                      empty={t('dashboard:empty')}
                    />
                  </ChartPanel>
                </div>

                <div className="mt-4 grid gap-4 xl:grid-cols-2">
                  <ChartPanel
                    title={t('dashboard:repo.endingSoonList')}
                    hint={t('dashboard:explain.repoEndingSoonList')}
                  >
                    {repo.endingSoonRows.length === 0 ? (
                      <EmptyCopy />
                    ) : (
                      <SimpleTable
                        headers={[
                          t('dashboard:title'),
                          t('dashboard:vendor'),
                          t('dashboard:endDate'),
                        ]}
                        rows={repo.endingSoonRows.map((row) => [
                          <Link
                            key={row.id}
                            to="/contract-repository/$submissionId"
                            params={{ submissionId: row.id }}
                            className="font-medium text-foreground hover:text-primary"
                          >
                            {row.title}
                          </Link>,
                          row.vendorName,
                          formatDate(row.endDate, locale),
                        ])}
                      />
                    )}
                  </ChartPanel>
                  <ChartPanel
                    title={t('dashboard:recentContracts')}
                    hint={t('dashboard:recentContractsHint')}
                  >
                    {data.recentContracts.length === 0 ? (
                      <EmptyCopy />
                    ) : (
                      <SimpleTable
                        headers={[
                          t('dashboard:title'),
                          t('dashboard:vendor'),
                          t('dashboard:status'),
                          t('dashboard:createdAt'),
                        ]}
                        rows={data.recentContracts.map((row) => [
                          row.title,
                          row.vendorName,
                          <StatusPill key={row.id} status={row.status} />,
                          formatDate(row.createdAt, locale),
                        ])}
                      />
                    )}
                  </ChartPanel>
                </div>
              </div>
            ) : null}

            {activeTab === 'lifecycle' ? (
              <div>
                <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  <MetricTile
                    icon={ClipboardDocumentCheckIcon}
                    tone="info"
                    label={t('dashboard:inFlight')}
                    value={kpis.inFlight}
                    explain={t('dashboard:inFlightHint')}
                  />
                  <MetricTile
                    icon={ClipboardDocumentListIcon}
                    tone="warning"
                    label={t('dashboard:pendingApprovals')}
                    value={kpis.pendingApprovals}
                    explain={t('dashboard:pendingApprovalsHint')}
                  />
                  <MetricTile
                    label={t('dashboard:esignInitiated')}
                    value={kpis.esignInitiated}
                    explain={t('dashboard:esignInitiatedHint')}
                  />
                  <MetricTile
                    tone="danger"
                    label={t('dashboard:slaOverdue')}
                    value={kpis.slaOverdue}
                    explain={t('dashboard:slaOverdueHint')}
                  />
                  <MetricTile
                    tone="warning"
                    label={t('dashboard:modules.referback')}
                    value={kpis.referback}
                    explain={t('dashboard:modules.referbackHint')}
                  />
                  <MetricTile
                    label={t('dashboard:modules.drafts')}
                    value={kpis.drafts}
                    explain={t('dashboard:modules.draftsHint')}
                  />
                  <MetricTile
                    tone="success"
                    label={t('dashboard:modules.executed')}
                    value={kpis.executed}
                    explain={t('dashboard:modules.executedHint')}
                  />
                </div>
                <div className="grid gap-4 xl:grid-cols-2">
                  <ChartPanel
                    title={t('dashboard:contractStatus')}
                    hint={t('dashboard:contractStatusHint')}
                  >
                    <DashboardDonut
                      rows={data.statusDistribution.map((r) => ({
                        name: r.status.replace(/_/g, ' '),
                        value: r.count,
                      }))}
                      empty={t('dashboard:empty')}
                    />
                  </ChartPanel>
                  <ChartPanel
                    title={t('dashboard:approvalOutcomes')}
                    hint={t('dashboard:approvalOutcomesHint')}
                  >
                    <DashboardDonut
                      rows={(data.lifecycle?.approvalOutcomes ?? []).map((r) => ({
                        name: t(`dashboard:activity.approval_${r.label}`, {
                          defaultValue: r.label.replace(/_/g, ' '),
                        }),
                        value: r.count,
                      }))}
                      empty={t('dashboard:empty')}
                    />
                  </ChartPanel>
                  <ChartPanel
                    title={t('dashboard:approvalBottlenecks')}
                    hint={t('dashboard:approvalBottlenecksHint')}
                  >
                    <DashboardHBar
                      rows={data.bottlenecks.map((r) => ({
                        name: r.levelLabel,
                        value: r.avgDays,
                      }))}
                      empty={t('dashboard:empty')}
                    />
                  </ChartPanel>
                </div>
                <div className="mt-4">
                  <ChartPanel
                    title={t('dashboard:recentActivity')}
                    hint={t('dashboard:recentActivityHint')}
                  >
                    {data.recentActivity.length === 0 ? (
                      <EmptyCopy />
                    ) : (
                      <ul className="divide-y divide-brand-border">
                        {data.recentActivity.map((item) => (
                          <li
                            key={`${item.type}-${item.id}-${item.at}`}
                            className="flex items-start justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                          >
                            <div className="flex min-w-0 gap-3">
                              <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-brand" />
                              <div className="min-w-0">
                                <p className="line-clamp-2 text-sm font-medium leading-snug">
                                  {item.title}
                                </p>
                                <p className="text-brand-muted text-xs">
                                  {t(`dashboard:activity.${item.type}`, {
                                    defaultValue: item.type.replace(/_/g, ' '),
                                  })}
                                </p>
                              </div>
                            </div>
                            <time className="text-brand-muted shrink-0 text-xs">
                              {formatDate(item.at, locale)}
                            </time>
                          </li>
                        ))}
                      </ul>
                    )}
                  </ChartPanel>
                </div>
              </div>
            ) : null}

            {activeTab === 'procurement' ? (
              <div>
                <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  <MetricTile
                    tone="info"
                    label={t('dashboard:modules.rfps')}
                    value={rfps.data?.total ?? 0}
                    explain={t('dashboard:explain.rfpCount')}
                  />
                  <MetricTile
                    label={t('dashboard:modules.proposals')}
                    value={proposalRows.length}
                    explain={t('dashboard:modules.proposalsHint')}
                  />
                  <MetricTile
                    tone="success"
                    label={t('dashboard:pulse.positive')}
                    value={feedback.data?.pulse.positive ?? 0}
                    explain={t('dashboard:explain.pulsePositive')}
                  />
                  <MetricTile
                    tone="warning"
                    label={t('dashboard:pulse.needsReview')}
                    value={feedback.data?.pulse.needsReview ?? 0}
                    explain={t('dashboard:explain.pulseNeedsReview')}
                  />
                </div>
                <div className="grid gap-4 xl:grid-cols-2">
                  <ChartPanel
                    title={t('dashboard:modules.rfps')}
                    hint={t('dashboard:explain.rfpStatus')}
                  >
                    <DashboardDonut rows={rfpStatus} empty={t('dashboard:empty')} />
                  </ChartPanel>
                  <ChartPanel
                    title={t('dashboard:modules.proposals')}
                    hint={t('dashboard:explain.proposalStatus')}
                  >
                    <DashboardHBar rows={proposalStatus} empty={t('dashboard:empty')} />
                  </ChartPanel>
                  <ChartPanel
                    title={t('dashboard:modules.feedback')}
                    hint={t('dashboard:explain.feedbackPulse')}
                  >
                    <DashboardDonut rows={pulseRows} empty={t('dashboard:empty')} />
                  </ChartPanel>
                  <ChartPanel
                    title={t('dashboard:procurement.byRfp')}
                    hint={t('dashboard:explain.proposalsByRfp')}
                  >
                    <DashboardHBar rows={proposalsByRfp} empty={t('dashboard:empty')} />
                  </ChartPanel>
                </div>
              </div>
            ) : null}

            {activeTab === 'finance' ? (
              <div>
                <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
                  <MetricTile
                    label={t('dashboard:finance.records')}
                    value={financeTotals.count}
                    explain={t('dashboard:explain.financeRecords')}
                  />
                  <MetricTile
                    icon={BanknotesIcon}
                    label={t('dashboard:finance.budget')}
                    value={formatCompact(financeTotals.budget, locale)}
                    explain={t('dashboard:explain.financeBudget')}
                  />
                  <MetricTile
                    tone="info"
                    label={t('dashboard:finance.committed')}
                    value={formatCompact(financeTotals.committed, locale)}
                    explain={t('dashboard:explain.financeCommitted')}
                  />
                  <MetricTile
                    label={t('dashboard:finance.invoiced')}
                    value={formatCompact(financeTotals.invoiced, locale)}
                    explain={t('dashboard:explain.financeInvoiced')}
                  />
                  <MetricTile
                    tone="success"
                    label={t('dashboard:finance.paid')}
                    value={formatCompact(financeTotals.paid, locale)}
                    explain={t('dashboard:explain.financePaid')}
                  />
                </div>
                <div className="grid gap-4 xl:grid-cols-2">
                  <ChartPanel
                    title={t('dashboard:finance.mix')}
                    hint={t('dashboard:explain.financeMix')}
                  >
                    <DashboardGroupedBar
                      categories={financeChart.categories}
                      series={financeChart.series}
                      empty={t('dashboard:empty')}
                    />
                  </ChartPanel>
                  <ChartPanel
                    title={t('dashboard:finance.totals')}
                    hint={t('dashboard:explain.financeTotals')}
                  >
                    <DashboardDonut
                      rows={[
                        { name: t('dashboard:finance.paid'), value: financeTotals.paid },
                        {
                          name: t('dashboard:finance.remaining'),
                          value: financeTotals.remaining,
                        },
                      ]}
                      empty={t('dashboard:empty')}
                    />
                  </ChartPanel>
                </div>
              </div>
            ) : null}
          </div>
        )}
      </PageBody>
    </Page>
  );
}

function EmptyCopy() {
  const { t } = useTranslation();
  return (
    <div className="flex h-40 items-center justify-center rounded-lg border border-dashed border-brand-border bg-brand-hover/50">
      <p className="text-sm text-brand-ink/50">{t('dashboard:empty')}</p>
    </div>
  );
}
