import type {
  FeedbackCategory,
  FieldResponse,
  OrganizationAnalysis,
  OrganizationFeedbackBundle,
  PulseCounts,
  SentimentLabel,
  SubmissionAnalysis,
  VendorAnalysis,
} from './vendor-sentiment.types.js';
import { FEEDBACK_CATEGORIES, inferCategory } from './feedback-categories.js';
import {
  deriveSentiment,
  deriveStarRating,
  normalizeResponses,
} from './field-response.js';

function extractConcernValues(responses: FieldResponse[]): string[] {
  const field = responses.find(
    (r) =>
      r.type === 'multiselect' ||
      r.type === 'multicheckbox' ||
      r.fieldKey.includes('concern'),
  );
  if (!field) return [];
  if (Array.isArray(field.value)) return field.value.map(String);
  return field.value ? [String(field.value)] : [];
}

function extractComment(responses: FieldResponse[]): string {
  const field =
    responses.find((r) => r.type === 'textarea') ??
    responses.find((r) => r.type === 'text');
  return field && typeof field.value === 'string' ? field.value : '';
}

function keyPhrasesFrom(text: string, concerns: string[]): string[] {
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 3);
  const freq = new Map<string, number>();
  for (const w of words) freq.set(w, (freq.get(w) ?? 0) + 1);
  const fromText = [...freq.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([w]) => w);
  return [
    ...new Set([...concerns.map((c) => c.toLowerCase()), ...fromText]),
  ].slice(0, 5);
}

function aggregateCategoryTags(
  submissions: { responses: FieldResponse[] }[],
): { label: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const sub of submissions) {
    const concerns = extractConcernValues(sub.responses)
      .map((c) => c.trim())
      .filter(Boolean);
    const comment = extractComment(sub.responses);
    const fromComment = keyPhrasesFrom(comment, []).filter(
      (phrase) =>
        !concerns.some((c) => c.toLowerCase() === phrase.toLowerCase()),
    );
    for (const tag of [...new Set([...concerns, ...fromComment])]) {
      counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([label, count]) => ({ label, count }));
}

const CATEGORY_DONUT_COLORS = [
  '#f59e0b',
  '#eab308',
  '#f97316',
  '#fb923c',
  '#fbbf24',
  '#fcd34d',
  '#fdba74',
  '#fde68a',
];

function sentimentStackSeries(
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
      itemStyle: { color: '#22c55e' },
    },
    {
      name: 'Neutral',
      type: 'bar' as const,
      stack: 'sentiment',
      data: rows.map((r) => r.neutral + r.needsReview),
      itemStyle: { color: '#94a3b8' },
    },
    {
      name: 'Negative',
      type: 'bar' as const,
      stack: 'sentiment',
      data: rows.map((r) => r.negative),
      itemStyle: { color: '#f43f5e' },
    },
  ];
}

function buildVendorSentimentBar(vendors: VendorAnalysis[]) {
  return {
    tooltip: { trigger: 'axis' },
    legend: {
      top: 0,
      left: 'center',
      itemWidth: 10,
      itemHeight: 8,
      itemGap: 8,
      textStyle: { fontSize: 10 },
    },
    grid: { left: 36, right: 12, top: 36, bottom: 52 },
    xAxis: {
      type: 'category',
      data: vendors.map((v) =>
        v.vendorName.length > 14
          ? `${v.vendorName.slice(0, 12)}…`
          : v.vendorName,
      ),
      axisLabel: { interval: 0, rotate: 25, fontSize: 9 },
    },
    yAxis: { type: 'value', minInterval: 1 },
    series: sentimentStackSeries(vendors.map((v) => v.pulse)),
  };
}

function buildDepartmentSentimentBar(submissions: SubmissionAnalysis[]) {
  const order: string[] = [];
  const byDept = new Map<string, PulseCounts>();
  for (const sub of submissions) {
    const dept = sub.submitter.department?.trim() || 'Unknown';
    if (!byDept.has(dept)) {
      order.push(dept);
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
  order.sort((a, b) => a.localeCompare(b));
  return {
    tooltip: { trigger: 'axis' },
    legend: {
      top: 0,
      left: 'center',
      itemWidth: 10,
      itemHeight: 8,
      itemGap: 8,
      textStyle: { fontSize: 10 },
    },
    grid: { left: 36, right: 12, top: 36, bottom: 52 },
    xAxis: {
      type: 'category',
      data: order.map((d) => (d.length > 14 ? `${d.slice(0, 12)}…` : d)),
      axisLabel: { interval: 0, rotate: 25, fontSize: 9 },
    },
    yAxis: { type: 'value', minInterval: 1 },
    series: sentimentStackSeries(order.map((d) => byDept.get(d)!)),
  };
}

function buildCategoryDonut(submissions: SubmissionAnalysis[]) {
  const tags = aggregateCategoryTags(submissions);
  return {
    tooltip: { trigger: 'item' },
    legend: {
      bottom: 0,
      left: 'center',
      itemWidth: 10,
      itemHeight: 8,
      itemGap: 6,
      textStyle: { fontSize: 9 },
    },
    series: [
      {
        type: 'pie',
        radius: ['45%', '68%'],
        center: ['50%', '42%'],
        label: { show: false },
        labelLine: { show: false },
        data: tags.map((tag, index) => ({
          name: tag.label,
          value: tag.count,
          itemStyle: {
            color: CATEGORY_DONUT_COLORS[index % CATEGORY_DONUT_COLORS.length],
          },
        })),
      },
    ],
  };
}

export function deterministicMeta(
  source: 'db' | 'fixture' | 'hybrid',
  cached = false,
): OrganizationAnalysis['meta'] {
  return {
    aiGenerated: false,
    advisory: true,
    modelId: source === 'fixture' ? 'deterministic-v1' : 'deterministic-db-v1',
    promptVersion: 'vendor-sentiment-v1',
    analyzedAt: new Date().toISOString(),
    cached,
  };
}

export function geminiEnrichedMeta(
  modelId: string,
): OrganizationAnalysis['meta'] {
  return {
    aiGenerated: true,
    advisory: true,
    modelId,
    promptVersion: 'vendor-sentiment-v2-enrich',
    analyzedAt: new Date().toISOString(),
    cached: false,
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

function renewalFromPulse(
  pulse: Omit<PulseCounts, 'overallPositivePercent'>,
): VendorAnalysis['renewalRecommendation'] {
  const total =
    pulse.positive + pulse.neutral + pulse.negative + pulse.needsReview || 1;
  const negRatio = pulse.negative / total;
  const posRatio = pulse.positive / total;

  if (negRatio >= 0.6) {
    return {
      decision: 'terminate',
      confidence: Number((0.7 + negRatio * 0.24).toFixed(2)),
      rationale:
        'Strong negative feedback signals high renewal risk. Prioritize issue remediation or an exit plan before the contract ends.',
      aiGenerated: true,
    };
  }
  if (negRatio >= 0.35) {
    return {
      decision: 'renegotiate',
      confidence: Number((0.68 + negRatio * 0.25).toFixed(2)),
      rationale:
        'Recurring concerns warrant commercial and service renegotiation before committing to another term.',
      aiGenerated: true,
    };
  }
  if (posRatio >= 0.6) {
    return {
      decision: 'renew',
      confidence: Number((0.68 + posRatio * 0.24).toFixed(2)),
      rationale:
        'Feedback supports continuing the relationship. Confirm remaining commitments and schedule a light renewal review.',
      aiGenerated: true,
    };
  }
  return {
    decision: 'needs_review',
    confidence: Number((0.64 + Math.max(posRatio, negRatio) * 0.2).toFixed(2)),
    rationale:
      'Signals are mixed. Collect stakeholder input and clarify open issues before deciding on renewal.',
    aiGenerated: true,
  };
}

export function computeAnalysis(
  bundle: OrganizationFeedbackBundle,
): OrganizationAnalysis {
  const allSubmissionAnalyses: VendorAnalysis['submissions'] = [];
  const vendorAnalyses: VendorAnalysis[] = [];
  const departments = new Set<string>();
  const monthlyBuckets = new Map<
    string,
    { volume: number; scores: number[] }
  >();

  for (const vendor of bundle.vendors) {
    const vendorSubmissions: VendorAnalysis['submissions'] = [];

    for (const sub of vendor.submissions) {
      departments.add(sub.submitter.department);
      const responses = normalizeResponses(sub.responses);
      const starRating = deriveStarRating(responses);
      const { sentiment, confidence } = deriveSentiment(responses, starRating);
      const concerns = extractConcernValues(responses);
      const comment = extractComment(responses);
      const category = inferCategory(comment, concerns);
      const keyPhrases = keyPhrasesFrom(comment, concerns);

      const month = sub.submittedAt.slice(0, 7);
      const bucket = monthlyBuckets.get(month) ?? { volume: 0, scores: [] };
      bucket.volume++;
      bucket.scores.push(
        sentiment === 'positive' ? 1 : sentiment === 'negative' ? -1 : 0,
      );
      monthlyBuckets.set(month, bucket);

      vendorSubmissions.push({
        submissionId: sub.submissionId,
        contractReference: vendor.vendorContext.contractReference,
        vendorName: vendor.vendorContext.vendorName,
        vendorId: vendor.vendorContext.vendorId,
        submitter: sub.submitter,
        starRating,
        sentiment,
        confidence,
        category,
        categorySource: 'ai',
        status: 'analyzed',
        submittedAt: sub.submittedAt,
        detail: {
          rationale: `Analysis based on satisfaction, responsiveness (${starRating ?? 'n/a'}/5), and feedback text.`,
          keyPhrases,
          clusterId: null,
        },
        responses,
      });
    }

    const sentiments = vendorSubmissions.map((s) => s.sentiment);
    const pulse = buildPulse(sentiments);
    const { overallPositivePercent: _, ...vendorPulse } = pulse;

    vendorAnalyses.push({
      vendorId: vendor.vendorContext.vendorId,
      vendorName: vendor.vendorContext.vendorName,
      contractReference: vendor.vendorContext.contractReference,
      expiryDate: vendor.vendorContext.expiryDate,
      daysUntilExpiry: vendor.vendorContext.daysUntilExpiry,
      pulse: vendorPulse,
      renewalRecommendation: renewalFromPulse(vendorPulse),
      atRisk: vendorPulse.negative >= vendorPulse.positive,
      pendingCount: vendor.campaign.pendingCount ?? 0,
      submissions: vendorSubmissions,
    });

    allSubmissionAnalyses.push(...vendorSubmissions);
  }

  const clusterMap = new Map<
    string,
    { label: string; category: FeedbackCategory; ids: string[] }
  >();
  for (const sub of allSubmissionAnalyses) {
    const concerns = extractConcernValues(sub.responses);
    const label = concerns[0] ?? sub.detail.keyPhrases[0] ?? 'General feedback';
    const key = `${sub.category}:${label}`;
    const existing = clusterMap.get(key) ?? {
      label,
      category: sub.category,
      ids: [],
    };
    existing.ids.push(sub.submissionId);
    clusterMap.set(key, existing);
  }

  const clusters = [...clusterMap.entries()]
    .filter(([, c]) => c.ids.length >= 1)
    .slice(0, 8)
    .map(([key, c], i) => ({
      clusterId: `cl_${String(i + 1).padStart(2, '0')}`,
      label: c.label,
      category: c.category,
      submissionIds: c.ids,
    }));

  for (const sub of allSubmissionAnalyses) {
    const concerns = extractConcernValues(sub.responses);
    const label = concerns[0] ?? sub.detail.keyPhrases[0] ?? 'General feedback';
    const cluster = clusters.find(
      (c) => c.label === label && c.category === sub.category,
    );
    if (cluster) sub.detail.clusterId = cluster.clusterId;
  }

  const orgSentiments = allSubmissionAnalyses.map((s) => s.sentiment);
  const orgCategories = allSubmissionAnalyses.map((s) => s.category);
  const orgPulse = buildPulse(orgSentiments);

  const monthlyImprovementTrends = [...monthlyBuckets.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, b]) => ({
      month,
      volume: b.volume,
      avgSentiment: Number(
        (b.scores.reduce((a, c) => a + c, 0) / (b.scores.length || 1)).toFixed(
          2,
        ),
      ),
    }));

  const categoryCounts = new Map<FeedbackCategory, number>();
  for (const c of orgCategories)
    categoryCounts.set(c, (categoryCounts.get(c) ?? 0) + 1);

  const openIssues: Partial<Record<FeedbackCategory, number>> = {};
  for (const sub of allSubmissionAnalyses) {
    if (
      sub.category === 'Defects and Bugs' ||
      sub.category === 'Integration Issues'
    ) {
      openIssues[sub.category] = (openIssues[sub.category] ?? 0) + 1;
    }
  }

  const satisfactionScores = allSubmissionAnalyses
    .map((s) => s.starRating)
    .filter((r): r is number => r !== null);
  const userSatisfactionScore =
    satisfactionScores.length > 0
      ? Math.round(
          (satisfactionScores.reduce((a, b) => a + b, 0) /
            satisfactionScores.length /
            5) *
            100,
        )
      : orgPulse.overallPositivePercent;

  const topUserRequests = [...categoryCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([category, count]) => ({
      category,
      count,
      theme: clusters.find((c) => c.category === category)?.label ?? category,
    }));

  const rootCauses = clusters
    .filter((c) => c.submissionIds.length >= 2)
    .map((c) => ({
      clusterId: c.clusterId,
      hypothesis: `Recurring "${c.label}" theme cited across ${c.submissionIds.length} submissions.`,
      category: c.category,
    }));

  const backlog = clusters
    .filter((c) => c.submissionIds.length >= 2)
    .slice(0, 5)
    .map((c, i) => ({
      id: `bl_${String(i + 1).padStart(2, '0')}`,
      title: `Address ${c.label} with ${vendorAnalyses.find((v) => v.submissions.some((s) => c.submissionIds.includes(s.submissionId)))?.vendorName ?? 'vendor'}`,
      priority:
        c.submissionIds.length >= 3 ? ('high' as const) : ('medium' as const),
      category: c.category,
      aiGenerated: true as const,
    }));

  const categoryTags = aggregateCategoryTags(allSubmissionAnalyses);

  return {
    meta: deterministicMeta('fixture', true),
    organization: {
      pulse: orgPulse,
      widgets: {
        userSatisfactionScore,
        topUserRequests,
        openIssuesByCategory: openIssues,
        themesIdentified: {
          count: categoryTags.length,
          top: categoryTags.slice(0, 3).map((t) => t.label),
        },
        monthlyImprovementTrends,
        featureAdoptionRate: null,
        manualEffortReduction: null,
        averageProcessingTime: null,
      },
      clusters,
      rootCauses,
      backlog,
      charts: {
        vendorSentimentBar: buildVendorSentimentBar(vendorAnalyses),
        departmentSentimentBar: buildDepartmentSentimentBar(
          allSubmissionAnalyses,
        ),
        categoryDonut: buildCategoryDonut(allSubmissionAnalyses),
      },
    },
    vendors: vendorAnalyses,
    filters: {
      vendors: bundle.vendors.map((v) => ({
        id: v.vendorContext.vendorId,
        name: v.vendorContext.vendorName,
      })),
      departments: [...departments].sort(),
      sentiments: ['positive', 'neutral', 'negative', 'needs_review'],
      categories: [...FEEDBACK_CATEGORIES],
    },
  };
}
