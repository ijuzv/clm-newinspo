import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  ClipboardDocumentCheckIcon,
  ClipboardDocumentListIcon,
  DocumentTextIcon,
  FolderOpenIcon,
} from '@heroicons/react/24/outline';
import { useTranslation } from '@clm/language';
import { GreetingHeader } from '../../../components/layout/greeting-header.js';
import { Page, PageBody } from '../../../components/layout/page.js';
import { SegmentTabs } from '../../../components/segment-tabs.js';
import { fetchDashboardSummary } from '../api/queries.js';
import type { DashboardNamedCount } from '../api/types.js';
import { DashboardDonut, DashboardHBar } from './dashboard-charts.js';
import { ChartPanel, MetricTile } from './dashboard-shell.js';

type SummarySectionProps = {
  rows: DashboardNamedCount[];
  /** i18n key prefix for label lookup; falls back to raw API label. */
  labelKey?: (label: string) => string;
  chartTitle: string;
  icon?: typeof FolderOpenIcon;
};

type SummaryTabId = 'lifecycle' | 'repository' | 'rfp' | 'proposals';

const TILE_TONES = ['info', 'success', 'warning', 'danger', 'default'] as const;

const SUMMARY_TAB_ICONS: Record<SummaryTabId, typeof FolderOpenIcon> = {
  lifecycle: ClipboardDocumentListIcon,
  repository: FolderOpenIcon,
  rfp: ClipboardDocumentCheckIcon,
  proposals: DocumentTextIcon,
};

function SummarySection({
  rows,
  labelKey,
  chartTitle,
  icon: Icon,
}: SummarySectionProps) {
  const { t } = useTranslation();
  if (!rows.length) return null;

  const chartRows = rows.map((r) => ({
    name: labelKey?.(r.label) ?? r.label,
    value: r.count,
  }));

  return (
    <div>
      <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {rows.map((row, i) => (
          <MetricTile
            key={row.label}
            icon={Icon}
            tone={TILE_TONES[i % TILE_TONES.length]}
            label={labelKey?.(row.label) ?? row.label}
            value={row.count}
            explain={t('dashboard:explain.summaryCount')}
          />
        ))}
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        <ChartPanel title={chartTitle} hint={t('dashboard:explain.summaryMix')}>
          <DashboardDonut rows={chartRows} empty={t('dashboard:empty')} />
        </ChartPanel>
        <ChartPanel
          title={t('dashboard:summary.byCount')}
          hint={t('dashboard:explain.summaryByCount')}
        >
          <DashboardHBar rows={chartRows} empty={t('dashboard:empty')} />
        </ChartPanel>
      </div>
    </div>
  );
}

/** Non-admin dashboard — same shell/tiles/charts as overview, summary API data. */
export function SummaryDashboard() {
  const { t } = useTranslation();
  const [activeTab, setActiveTab] = useState<SummaryTabId>('lifecycle');
  const query = useQuery({
    queryKey: ['dashboard', 'summary'],
    queryFn: fetchDashboardSummary,
  });

  const data = query.data;

  const labelLifecycle = useMemo(
    () => (label: string) =>
      t(`dashboard:summary.lifecycle.${label}`, { defaultValue: label }),
    [t],
  );
  const labelRepo = useMemo(
    () => (label: string) =>
      t(`dashboard:repo.${label}`, {
        defaultValue: t(`dashboard:repoStatus.${label}`, {
          defaultValue: label.replace(/_/g, ' '),
        }),
      }),
    [t],
  );
  const labelRfp = useMemo(
    () => (label: string) =>
      t(`dashboard:summary.rfp.${label}`, { defaultValue: label }),
    [t],
  );
  const labelProposal = useMemo(
    () => (label: string) =>
      t(`dashboard:proposalStatus.${label}`, {
        defaultValue: t(`dashboard:summary.proposal.${label}`, {
          defaultValue: label.replace(/_/g, ' '),
        }),
      }),
    [t],
  );

  const hasAny =
    !!data &&
    (data.contracts_lifecycle.length > 0 ||
      data.repository.length > 0 ||
      data.rfp_management.length > 0 ||
      data.proposal_management.length > 0);

  const availableTabs = useMemo(() => {
    if (!data) return [] as SummaryTabId[];
    const tabs: SummaryTabId[] = [];
    if (data.contracts_lifecycle.length) tabs.push('lifecycle');
    if (data.repository.length) tabs.push('repository');
    if (data.rfp_management.length) tabs.push('rfp');
    if (data.proposal_management.length) tabs.push('proposals');
    return tabs;
  }, [data]);

  const visibleTab = availableTabs.includes(activeTab)
    ? activeTab
    : availableTabs[0];

  const tabItems = useMemo(
    () =>
      availableTabs.map((id) => {
        const Icon = SUMMARY_TAB_ICONS[id];
        return {
          id,
          label: t(`dashboard:sections.${id}`),
          hint: t(`dashboard:sections.${id}Hint`),
          icon: <Icon aria-hidden />,
        };
      }),
    [availableTabs, t],
  );

  return (
    <Page
      width="wide"
      className="clm-page--viewport clm-dashboard-page flex min-h-0 flex-1 flex-col overflow-hidden"
    >
      <PageBody className="clm-page-body--scroll scrollbar-none min-h-0 flex-1 overflow-y-auto pb-6">
        <div className="clm-dashboard-sticky">
          <GreetingHeader subtitle={t('dashboard:summaryDescription')} />
          {visibleTab ? (
            <SegmentTabs
              items={tabItems}
              value={visibleTab}
              onChange={setActiveTab}
              aria-label={t('dashboard:summaryDescription')}
              className="mb-0"
            />
          ) : null}
        </div>

        {query.isError || !data ? (
          query.isLoading ? null : (
            <p className="text-danger text-sm">{t('dashboard:loadFailed')}</p>
          )
        ) : !hasAny ? (
          <div className="flex h-40 items-center justify-center rounded-lg border border-dashed border-brand-border bg-brand-hover/50">
            <p className="text-sm text-brand-ink/50">{t('dashboard:empty')}</p>
          </div>
        ) : (
          <div
            className={
              query.isFetching ? 'opacity-90 transition-opacity' : undefined
            }
          >
            {visibleTab === 'lifecycle' ? (
              <SummarySection
                rows={data.contracts_lifecycle}
                labelKey={labelLifecycle}
                chartTitle={t('dashboard:summary.lifecycleMix')}
                icon={ClipboardDocumentListIcon}
              />
            ) : null}
            {visibleTab === 'repository' ? (
              <SummarySection
                rows={data.repository}
                labelKey={labelRepo}
                chartTitle={t('dashboard:repo.status')}
                icon={FolderOpenIcon}
              />
            ) : null}
            {visibleTab === 'rfp' ? (
              <SummarySection
                rows={data.rfp_management}
                labelKey={labelRfp}
                chartTitle={t('dashboard:summary.rfpMix')}
                icon={ClipboardDocumentCheckIcon}
              />
            ) : null}
            {visibleTab === 'proposals' ? (
              <SummarySection
                rows={data.proposal_management}
                labelKey={labelProposal}
                chartTitle={t('dashboard:summary.proposalMix')}
                icon={DocumentTextIcon}
              />
            ) : null}
          </div>
        )}
      </PageBody>
    </Page>
  );
}
