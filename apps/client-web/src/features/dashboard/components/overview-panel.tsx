import { useMemo } from 'react';
import { Link } from '@tanstack/react-router';
import {
  BanknotesIcon,
  ClipboardDocumentListIcon,
  FolderOpenIcon,
  Squares2X2Icon,
  UsersIcon,
} from '@heroicons/react/24/outline';
import { useTranslation } from '@clm/language';
import type {
  DashboardOverview,
  DashboardRepository,
} from '../api/types.js';
import type { RfpListApiItem } from '../../rfp-management/api/rfp-form-api.js';
import {
  DashboardDonut,
  DashboardHBar,
  DashboardLine,
} from './dashboard-charts.js';
import { ChartPanel, MetricTile } from './dashboard-shell.js';
import {
  formatCompact,
  formatDate,
  SimpleTable,
  StatusPill,
} from './dashboard-widgets.js';

const TABLE_LIMIT = 6;

type OverviewPanelProps = {
  data: DashboardOverview;
  repo: DashboardRepository;
  rfpItems: RfpListApiItem[];
  overallFeature: { name: string; value: number }[];
  locale: string;
};

function EmptyCopy() {
  const { t } = useTranslation();
  return (
    <div className="flex h-40 items-center justify-center rounded-lg border border-dashed border-brand-border bg-brand-hover/50">
      <p className="text-sm text-brand-ink/50">{t('dashboard:empty')}</p>
    </div>
  );
}

/** Cross-module Overview: KPIs, charts, and latest lists from existing payload. */
export function OverviewPanel({
  data,
  repo,
  rfpItems,
  overallFeature,
  locale,
}: OverviewPanelProps) {
  const { t } = useTranslation();
  const kpis = data.kpis;

  const activityRows = useMemo(
    () =>
      (data.overall?.activityByFeature ?? []).map((r) => ({
        name: t(`dashboard:overall.${r.label}`, { defaultValue: r.label }),
        value: r.count,
      })),
    [data.overall?.activityByFeature, t],
  );

  const healthRows = useMemo(
    () =>
      (data.overall?.portfolioHealth ?? [])
        .filter((r) => r.count > 0)
        .map((r) => ({
          name: t(`dashboard:repoStatus.${r.label}`, {
            defaultValue: r.label.replace(/_/g, ' '),
          }),
          value: r.count,
        })),
    [data.overall?.portfolioHealth, t],
  );

  const latestRfps = useMemo(() => {
    return [...rfpItems]
      .sort((a, b) => {
        const aAt = a.updatedAt ?? a.createdAt ?? '';
        const bAt = b.updatedAt ?? b.createdAt ?? '';
        return bAt.localeCompare(aAt);
      })
      .slice(0, TABLE_LIMIT);
  }, [rfpItems]);

  const topVendors = useMemo(
    () => (repo.byVendorCount ?? []).slice(0, TABLE_LIMIT),
    [repo.byVendorCount],
  );

  const recentContracts = data.recentContracts.slice(0, TABLE_LIMIT);
  const upcomingRenewals = data.upcomingRenewals.slice(0, TABLE_LIMIT);

  return (
    <div>
      <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <MetricTile
          icon={Squares2X2Icon}
          tone="info"
          label={t('dashboard:overall.volume')}
          value={overallFeature.reduce((s, r) => s + r.value, 0)}
          explain={t('dashboard:explain.overallVolume')}
        />
        <MetricTile
          icon={FolderOpenIcon}
          tone="success"
          label={t('dashboard:repo.total')}
          value={repo.total}
          explain={t('dashboard:repo.totalHint')}
        />
        <MetricTile
          icon={ClipboardDocumentListIcon}
          tone="warning"
          label={t('dashboard:pendingApprovals')}
          value={kpis.pendingApprovals}
          explain={t('dashboard:pendingApprovalsHint')}
        />
        <MetricTile
          icon={UsersIcon}
          label={t('dashboard:totalVendors')}
          value={kpis.totalVendors}
          explain={t('dashboard:totalVendorsHint')}
        />
        <MetricTile
          icon={BanknotesIcon}
          label={t('dashboard:budgetInRange')}
          value={formatCompact(kpis.budgetInRange, locale)}
          explain={t('dashboard:budgetInRangeHint')}
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <ChartPanel
          title={t('dashboard:overall.mix')}
          hint={t('dashboard:explain.overallMix')}
        >
          <DashboardDonut
            rows={(data.overall?.mix ?? []).map((r) => ({
              name: t(`dashboard:overall.${r.label}`, {
                defaultValue: r.label,
              }),
              value: r.count,
            }))}
            empty={t('dashboard:empty')}
          />
        </ChartPanel>
        <ChartPanel
          title={t('dashboard:overall.activity')}
          hint={t('dashboard:explain.overallActivity')}
        >
          <DashboardHBar rows={activityRows} empty={t('dashboard:empty')} />
        </ChartPanel>
        <ChartPanel
          title={t('dashboard:overall.portfolioHealth')}
          hint={t('dashboard:explain.overallPortfolioHealth')}
        >
          <DashboardDonut rows={healthRows} empty={t('dashboard:empty')} />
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
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <ChartPanel
          title={t('dashboard:recentContracts')}
          hint={t('dashboard:recentContractsHint')}
        >
          {recentContracts.length === 0 ? (
            <EmptyCopy />
          ) : (
            <SimpleTable
              headers={[
                t('dashboard:title'),
                t('dashboard:vendor'),
                t('dashboard:status'),
                t('dashboard:createdAt'),
              ]}
              rows={recentContracts.map((row) => [
                <Link
                  key={row.id}
                  to="/contract-repository/$submissionId"
                  params={{ submissionId: row.id }}
                  className="font-medium text-foreground hover:text-primary"
                >
                  {row.title}
                </Link>,
                row.vendorName,
                <StatusPill key={`${row.id}-status`} status={row.status} />,
                formatDate(row.createdAt, locale),
              ])}
            />
          )}
        </ChartPanel>

        <ChartPanel
          title={t('dashboard:overall.latestRfps')}
          hint={t('dashboard:explain.overallLatestRfps')}
        >
          {latestRfps.length === 0 ? (
            <EmptyCopy />
          ) : (
            <SimpleTable
              headers={[
                t('dashboard:title'),
                t('dashboard:status'),
                t('dashboard:overall.deadline'),
              ]}
              rows={latestRfps.map((row) => [
                <Link
                  key={row.id}
                  to="/rfp-management/$rfpId"
                  params={{ rfpId: row.id }}
                  className="font-medium text-foreground hover:text-primary"
                >
                  {row.rfpName || row.rfpNumber || row.id}
                </Link>,
                <StatusPill key={`${row.id}-status`} status={row.status} />,
                row.submissionDeadline
                  ? formatDate(row.submissionDeadline, locale)
                  : '—',
              ])}
            />
          )}
        </ChartPanel>

        <ChartPanel
          title={t('dashboard:upcomingRenewals')}
          hint={t('dashboard:upcomingRenewalsHint')}
        >
          {upcomingRenewals.length === 0 ? (
            <EmptyCopy />
          ) : (
            <SimpleTable
              headers={[
                t('dashboard:title'),
                t('dashboard:vendor'),
                t('dashboard:endDate'),
              ]}
              rows={upcomingRenewals.map((row) => [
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
          title={t('dashboard:overall.topVendors')}
          hint={t('dashboard:explain.overallTopVendors')}
        >
          {topVendors.length === 0 ? (
            <EmptyCopy />
          ) : (
            <SimpleTable
              headers={[
                t('dashboard:vendor'),
                t('dashboard:overall.contractCount'),
              ]}
              rows={topVendors.map((row) => [
                row.label,
                row.count.toLocaleString(locale),
              ])}
            />
          )}
        </ChartPanel>
      </div>
    </div>
  );
}
