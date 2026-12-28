import { useMemo, useState } from 'react';
import { useTranslation } from '@clm/language';
import {
  ChartBarIcon,
  ChatBubbleLeftRightIcon,
  PlusIcon,
  QueueListIcon,
} from '@heroicons/react/24/outline';
import { Button } from '@heroui/react';
import { PageHeader } from '../../../components/layout/page.js';
import { SegmentTabs } from '../../../components/segment-tabs.js';
import {
  FeatureScrollPage,
  KpiStrip,
  ProcurementPageLink,
} from '../../rfp-management/components/procurement-ui.js';
import { EmptyState } from '../../user-management/components/shared/entity-ui.js';
import { UmSelect } from '../../user-management/components/shared/um-select.js';
import { useVendorFeedbackDashboard } from '../api/queries.js';
import { FeedbackCampaignModal } from '../components/feedback-campaign-modal.js';
import { FeedbackListTable } from '../components/feedback-list-table.js';
import { FeedbackSentimentPanel } from '../components/feedback-sentiment-panel.js';

type FeedbackTab = 'responses' | 'sentiment';

/** ponytail: hide Sentiment-tab shortcut; flip to true to show “View AI Insights →” again. */
const SHOW_SENTIMENT_AI_INSIGHTS_LINK = false;

export function VendorFeedbackPage() {
  const { t } = useTranslation();
  const { data, isLoading, error } = useVendorFeedbackDashboard();
  const [activeTab, setActiveTab] = useState<FeedbackTab>('responses');
  const [campaignOpen, setCampaignOpen] = useState(false);
  const [vendorFilter, setVendorFilter] = useState('');

  const dashboard = data;
  const entries = dashboard?.entries ?? [];
  const openRequests = dashboard?.requests.length ?? 0;

  const vendorOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const e of entries) map.set(e.vendorId, e.vendorName);
    return [
      { id: '', label: t('vendorFeedback:filters.allVendors') },
      ...[...map.entries()].map(([id, label]) => ({ id, label })),
    ];
  }, [entries, t]);

  const filteredEntries = useMemo(() => {
    if (!vendorFilter) return entries;
    return entries.filter((e) => e.vendorId === vendorFilter);
  }, [entries, vendorFilter]);

  const tabItems = useMemo(
    () =>
      [
        {
          id: 'responses' as const,
          label: t('vendorFeedback:tabs.responses'),
          icon: <QueueListIcon aria-hidden />,
        },
        {
          id: 'sentiment' as const,
          label: t('vendorFeedback:tabs.sentiment'),
          icon: <ChartBarIcon aria-hidden />,
        },
      ] as const,
    [t],
  );

  const kpis = dashboard
    ? [
      {
        label: t('vendorFeedback:stats.responses'),
        value: entries.length,
        accent: 'default' as const,
      },
      {
        label: t('vendorFeedback:stats.vendors'),
        value: new Set(entries.map((e) => e.vendorId)).size,
        accent: 'sky' as const,
      },
      {
        label: t('vendorFeedback:stats.openCampaigns'),
        value: openRequests,
        accent: 'amber' as const,
      },
      {
        label: t('vendorFeedback:stats.positive'),
        value: `${dashboard.pulse.overallPositivePercent}%`,
        accent: 'emerald' as const,
      },
    ]
    : [];

  return (
    <FeatureScrollPage
      demo
      bodyClassName="flex flex-col gap-4 pb-1"
      header={
        <PageHeader
          title={t('vendorFeedback:title')}
          description={t('vendorFeedback:description')}
          icon={ChatBubbleLeftRightIcon}
          actions={
            <ProcurementPageLink to="/ai-insights" className="w-full sm:w-auto">
              {t('vendorFeedback:openAiInsights')}
            </ProcurementPageLink>
          }
        />
      }
    >
      {isLoading && (
        <p className="text-sm text-brand-muted">{t('common:loading')}</p>
      )}

      {error && (
        <p className="text-sm text-danger">
          {t('vendorFeedback:errors.loadFailed')}
        </p>
      )}

      {dashboard && !isLoading ? (
        <>
          <KpiStrip items={kpis} />

          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between lg:gap-3">
            <SegmentTabs
              items={tabItems}
              value={activeTab}
              onChange={setActiveTab}
              aria-label={t('vendorFeedback:tabs.aria')}
              className="mb-0 w-full min-w-0 lg:w-auto lg:shrink-0"
            />
            <div className="flex w-full min-w-0 flex-nowrap items-center justify-end gap-2 lg:w-auto">
              {activeTab === 'responses' ? (
                <div className="min-w-0 flex-1 lg:w-44 lg:flex-none">
                  <UmSelect
                    filter
                    value={vendorFilter}
                    onChange={setVendorFilter}
                    options={vendorOptions}
                    placeholder={t('vendorFeedback:filters.vendor')}
                  />
                </div>
              ) : null}
              {activeTab === 'sentiment' && SHOW_SENTIMENT_AI_INSIGHTS_LINK ? (
                <ProcurementPageLink
                  to="/ai-insights"
                  className="inline-flex h-9 shrink-0 items-center justify-center"
                >
                  {t('vendorFeedback:sentiment.openAiInsights')}
                </ProcurementPageLink>
              ) : null}
              <Button
                className="h-9 shrink-0 cursor-pointer rounded-lg"
                onPress={() => setCampaignOpen(true)}
              >
                <PlusIcon className="size-4" aria-hidden />
                {t('vendorFeedback:form.title')}
              </Button>
            </div>
          </div>

          {activeTab === 'responses' ? (
            entries.length > 0 ? (
              <FeedbackListTable entries={filteredEntries} embedded />
            ) : (
              <EmptyState message={t('vendorFeedback:list.empty')} />
            )
          ) : null}

          {activeTab === 'sentiment' ? (
            <FeedbackSentimentPanel dashboard={dashboard} />
          ) : null}

          <FeedbackCampaignModal
            open={campaignOpen}
            onClose={() => setCampaignOpen(false)}
            vendors={dashboard.vendors}
            defaultClient="Northwind Holdings"
          />
        </>
      ) : null}
    </FeatureScrollPage>
  );
}
