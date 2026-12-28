import { useEffect, useMemo, useState } from 'react';
import type {
  FeedbackCategory,
  FieldResponse,
  OrganizationAnalysis,
  PulseCounts,
  SentimentFilters,
  SentimentLabel,
  SubmissionAnalysis,
  VendorAnalysis,
} from '../api/types.js';
import {
  CHART_SENTIMENT,
  donutColor,
} from '../lib/sentiment-tones.js';

function categoryTags(submissions: { responses: FieldResponse[] }[]) {
  const counts = new Map<string, number>();
  for (const sub of submissions) {
    for (const r of sub.responses) {
      if (
        r.type === 'multiselect' ||
        r.type === 'multicheckbox' ||
        r.fieldKey.includes('concern')
      ) {
        const vals = Array.isArray(r.value)
          ? r.value.map(String)
          : r.value
            ? [String(r.value)]
            : [];
        for (const v of vals) counts.set(v, (counts.get(v) ?? 0) + 1);
      }
      if (r.type === 'textarea' && typeof r.value === 'string') {
        for (const w of r.value
          .toLowerCase()
          .split(/\s+/)
          .filter((x) => x.length > 3)
          .slice(0, 3)) {
          counts.set(w, (counts.get(w) ?? 0) + 1);
        }
      }
    }
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
}

function stackSeries(
  rows: {
    positive: number;
    neutral: number;
    negative: number;
    needsReview: number;
  }[],
) {
  return [
    {
      name: 'Positive',
      type: 'bar' as const,
      stack: 'sentiment',
      data: rows.map((r) => r.positive),
      itemStyle: { color: CHART_SENTIMENT.positive },
    },
    {
      name: 'Neutral',
      type: 'bar' as const,
      stack: 'sentiment',
      data: rows.map((r) => r.neutral + r.needsReview),
      itemStyle: { color: CHART_SENTIMENT.neutral },
    },
    {
      name: 'Negative',
      type: 'bar' as const,
      stack: 'sentiment',
      data: rows.map((r) => r.negative),
      itemStyle: { color: CHART_SENTIMENT.negative },
    },
  ];
}

function buildChartsForScope(
  vendors: VendorAnalysis[],
  submissions: SubmissionAnalysis[],
) {
  const deptOrder: string[] = [];
  const byDept = new Map<string, PulseCounts>();
  for (const sub of submissions) {
    const dept = sub.submitter.department?.trim() || 'Unknown';
    if (!byDept.has(dept)) {
      deptOrder.push(dept);
      byDept.set(dept, {
        positive: 0,
        neutral: 0,
        negative: 0,
        needsReview: 0,
        overallPositivePercent: 0,
      });
    }
    const p = byDept.get(dept)!;
    if (sub.sentiment === 'positive') p.positive++;
    else if (sub.sentiment === 'neutral') p.neutral++;
    else if (sub.sentiment === 'negative') p.negative++;
    else p.needsReview++;
  }
  deptOrder.sort((a, b) => a.localeCompare(b));
  const tags = categoryTags(submissions);

  return {
    vendorSentimentBar: {
      tooltip: { trigger: 'axis' },
      legend: {
        top: 0,
        left: 'center',
        itemWidth: 10,
        itemHeight: 8,
        textStyle: { fontSize: 10 },
      },
      grid: { left: 36, right: 12, top: 36, bottom: 52 },
      xAxis: {
        type: 'category',
        data: vendors.map((v) => v.vendorName),
        axisLabel: { interval: 0, rotate: 25, fontSize: 9 },
      },
      yAxis: { type: 'value', minInterval: 1 },
      series: stackSeries(vendors.map((v) => v.pulse)),
    },
    departmentSentimentBar: {
      tooltip: { trigger: 'axis' },
      legend: {
        top: 0,
        left: 'center',
        itemWidth: 10,
        itemHeight: 8,
        textStyle: { fontSize: 10 },
      },
      grid: { left: 36, right: 12, top: 36, bottom: 52 },
      xAxis: {
        type: 'category',
        data: deptOrder,
        axisLabel: { interval: 0, rotate: 25, fontSize: 9 },
      },
      yAxis: { type: 'value', minInterval: 1 },
      series: stackSeries(deptOrder.map((d) => byDept.get(d)!)),
    },
    categoryDonut: {
      tooltip: { trigger: 'item' },
      legend: {
        bottom: 0,
        left: 'center',
        itemWidth: 10,
        itemHeight: 8,
        textStyle: { fontSize: 9 },
      },
      series: [
        {
          type: 'pie',
          radius: ['45%', '68%'],
          center: ['50%', '42%'],
          label: { show: false },
          data: tags.map(([name, value], i) => ({
            name,
            value,
            itemStyle: { color: donutColor(i) },
          })),
        },
      ],
    },
  };
}

function buildPulse(sentiments: SentimentLabel[]): PulseCounts {
  const pulse = {
    positive: 0,
    neutral: 0,
    negative: 0,
    needsReview: 0,
    overallPositivePercent: 0,
  };
  for (const s of sentiments) {
    if (s === 'positive') pulse.positive++;
    else if (s === 'neutral') pulse.neutral++;
    else if (s === 'negative') pulse.negative++;
    else pulse.needsReview++;
  }
  const total = sentiments.length || 1;
  pulse.overallPositivePercent = Math.round((pulse.positive / total) * 100);
  return pulse;
}

function vendorScopedSubmissions(
  all: SubmissionAnalysis[],
  vendorId: string | null,
): SubmissionAnalysis[] {
  if (!vendorId) return all;
  return all.filter((s) => s.vendorId === vendorId);
}

function applyTableFilters(
  submissions: SubmissionAnalysis[],
  filters: Pick<SentimentFilters, 'sentiment' | 'category'>,
): SubmissionAnalysis[] {
  return submissions.filter((s) => {
    if (filters.sentiment && s.sentiment !== filters.sentiment) return false;
    if (filters.category && s.category !== filters.category) return false;
    return true;
  });
}

export function useSentimentFilters(data: OrganizationAnalysis | undefined) {
  const [filters, setFilters] = useState<SentimentFilters>({
    vendorId: null,
    department: null,
    sentiment: null,
    category: null,
  });

  const allSubmissions = useMemo(
    () => data?.vendors.flatMap((v) => v.submissions) ?? [],
    [data],
  );

  const scopedVendors = useMemo(() => {
    if (!data) return [];
    if (!filters.vendorId) return data.vendors;
    return data.vendors.filter((v) => v.vendorId === filters.vendorId);
  }, [data, filters.vendorId]);

  const vendorSubmissions = useMemo(
    () => vendorScopedSubmissions(allSubmissions, filters.vendorId),
    [allSubmissions, filters.vendorId],
  );

  const availableSentiments = useMemo(() => {
    const set = new Set<SentimentLabel>();
    for (const s of vendorSubmissions) set.add(s.sentiment);
    const order: SentimentLabel[] = [
      'positive',
      'neutral',
      'negative',
      'needs_review',
    ];
    return order.filter((s) => set.has(s));
  }, [vendorSubmissions]);

  const availableCategories = useMemo(() => {
    const set = new Set<FeedbackCategory>();
    for (const s of vendorSubmissions) set.add(s.category);
    return [...set].sort((a, b) => a.localeCompare(b));
  }, [vendorSubmissions]);

  // Drop stale sentiment/category when vendor scope changes.
  useEffect(() => {
    setFilters((prev) => {
      const next = { ...prev };
      let changed = false;
      if (prev.sentiment && !availableSentiments.includes(prev.sentiment)) {
        next.sentiment = null;
        changed = true;
      }
      if (prev.category && !availableCategories.includes(prev.category)) {
        next.category = null;
        changed = true;
      }
      return changed ? next : prev;
    });
  }, [availableSentiments, availableCategories, filters.vendorId]);

  const filteredSubmissions = useMemo(
    () =>
      applyTableFilters(vendorSubmissions, {
        sentiment: filters.sentiment,
        category: filters.category,
      }),
    [vendorSubmissions, filters.sentiment, filters.category],
  );

  const activeVendor: VendorAnalysis | null = useMemo(() => {
    if (!filters.vendorId || !data) return null;
    return data.vendors.find((v) => v.vendorId === filters.vendorId) ?? null;
  }, [data, filters.vendorId]);

  const pulse = useMemo(() => {
    if (activeVendor) {
      const p = activeVendor.pulse;
      const total = p.positive + p.neutral + p.negative + p.needsReview || 1;
      return {
        ...p,
        overallPositivePercent: Math.round((p.positive / total) * 100),
      };
    }
    return data?.organization.pulse ?? buildPulse([]);
  }, [activeVendor, data]);

  const charts = useMemo(
    () => buildChartsForScope(scopedVendors, vendorSubmissions),
    [scopedVendors, vendorSubmissions],
  );

  const vendorOptions = useMemo(() => data?.filters.vendors ?? [], [data]);

  return {
    filters,
    setFilters,
    filteredSubmissions,
    pulse,
    activeVendor,
    scopedVendors,
    charts,
    vendorOptions,
    availableSentiments,
    availableCategories,
  };
}
