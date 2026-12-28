import { useState } from 'react';
import { Button } from '@heroui/react';
import { useTranslation } from '@clm/language';
import { GreetingHeader } from '../../../components/layout/greeting-header.js';
import { Page, PageBody } from '../../../components/layout/page.js';
import {
  useAnalyzeVendorSentiment,
  useVendorSentimentDashboard,
} from '../api/queries.js';
import { useSentimentFilters } from '../hooks/use-sentiment-filters.js';
import { AtRiskVendorCards } from '../components/AtRiskVendorCards.js';
import { FeedbackTable } from '../components/FeedbackTable.js';
import { TableFilters, VendorFilter } from '../components/FiltersBar.js';
import { PulseStrip } from '../components/PulseStrip.js';
import { SubmissionDrawer } from '../components/SubmissionDrawer.js';
import { TrendCharts } from '../components/TrendCharts.js';

export function SentimentAnalysisPage() {
  const { t } = useTranslation('vendorSentiment');
  const { data, isLoading, isError } = useVendorSentimentDashboard();
  const analyze = useAnalyzeVendorSentiment();
  const {
    filters,
    setFilters,
    filteredSubmissions,
    pulse,
    scopedVendors,
    charts,
    vendorOptions,
    availableSentiments,
    availableCategories,
  } = useSentimentFilters(data);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const selectedSubmission =
    filteredSubmissions.find((s) => s.submissionId === selectedId) ?? null;

  if (isLoading) {
    return (
      <Page width="wide">
        <GreetingHeader subtitle={t('subtitle')} />
        <PageBody className="space-y-4">
          <div className="h-24 w-full animate-pulse rounded bg-brand-border" />
          <div className="h-64 w-full animate-pulse rounded bg-brand-border" />
        </PageBody>
      </Page>
    );
  }

  if (isError || !data) {
    return (
      <Page width="wide">
        <GreetingHeader subtitle={t('subtitle')} />
        <PageBody>
          <p className="text-danger-600">{t('loadError')}</p>
        </PageBody>
      </Page>
    );
  }

  return (
    <Page width="wide">
      <GreetingHeader
        subtitle={t('subtitle')}
        actions={
          <Button
            size="sm"
            variant="primary"
            isPending={analyze.isPending}
            onPress={() => analyze.mutate()}
          >
            {analyze.isPending ? t('analyzing') : t('reanalyze')}
          </Button>
        }
      />
      <PageBody className="space-y-4">

      {analyze.isError && (
        <p className="rounded-lg border border-red-200/90 bg-red-50/90 px-3 py-2 text-sm text-red-700 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200">
          {analyze.error instanceof Error
            ? analyze.error.message
            : t('analyzeError')}
        </p>
      )}

      <VendorFilter
        value={filters.vendorId}
        options={vendorOptions}
        labels={{
          vendor: t('filters.vendor'),
          all: t('filters.all'),
          search: t('filters.search'),
        }}
        onChange={(vendorId) =>
          setFilters((f) => ({
            ...f,
            vendorId,
            sentiment: null,
            category: null,
          }))
        }
      />

      <PulseStrip
        pulse={pulse}
        labels={{
          positive: t('pulse.positive'),
          neutral: t('pulse.neutral'),
          negative: t('pulse.negative'),
          needsReview: t('pulse.needsReview'),
        }}
        healthPercent={{
          percent: pulse.overallPositivePercent,
          title: t('healthRingTitle'),
        }}
      />

      <AtRiskVendorCards
        vendors={scopedVendors}
        labels={{
          atRisk: t('atRisk'),
          confidence: t('confidence'),
          daysToExpiry: t('daysToExpiry'),
          criticalRisks: t('outlook.criticalRisks'),
          concerns: t('concerns'),
          renewalStrengths: t('outlook.renewalStrengths'),
          none: t('outlook.none'),
          noneShort: t('outlook.noneShort'),
          decision: t('outlook.decision'),
          avgRating: t('outlook.avgRating'),
          avgConfidence: t('outlook.avgConfidence'),
          totalForms: t('outlook.totalForms'),
          rationale: t('outlook.rationale'),
        }}
      />

      <TrendCharts
        charts={charts}
        labels={{
          byVendor: t('charts.byVendor'),
          byDepartment: t('charts.byDepartment'),
          category: t('charts.category'),
        }}
      />

      <TableFilters
        filters={filters}
        sentiments={availableSentiments}
        categories={availableCategories}
        onChange={(patch) => setFilters((f) => ({ ...f, ...patch }))}
        labels={{
          sentiment: t('filters.sentiment'),
          category: t('filters.category'),
          all: t('filters.all'),
          search: t('filters.search'),
        }}
      />

      <FeedbackTable
        submissions={filteredSubmissions}
        selectedId={selectedId}
        onSelect={setSelectedId}
        labels={{
          contract: t('table.contract'),
          vendor: t('table.vendor'),
          submittedBy: t('table.submittedBy'),
          rating: t('table.rating'),
          sentiment: t('table.sentiment'),
          confidence: t('table.confidence'),
          loadMore: t('table.loadMore'),
        }}
      />
      <SubmissionDrawer
        submission={selectedSubmission}
        onClose={() => setSelectedId(null)}
        labels={{
          title: t('drawer.title'),
          formResponses: t('drawer.formResponses'),
          aiAnalysis: t('drawer.aiAnalysis'),
          rationale: t('drawer.rationale'),
          keyPhrases: t('drawer.keyPhrases'),
          category: t('drawer.category'),
          confidence: t('drawer.confidence'),
          advisory: t('drawer.advisory'),
          close: t('drawer.close'),
          redacted: t('drawer.redacted'),
        }}
      />
      </PageBody>
    </Page>
  );
}
