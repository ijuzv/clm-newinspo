import type {
  FeedbackCategory,
  OrganizationAnalysis,
  SentimentLabel,
} from './vendor-sentiment.types.js';
import { geminiEnrichedMeta } from './compute-analysis.js';
import { FEEDBACK_CATEGORIES } from './feedback-categories.js';

type EnrichmentPayload = {
  submissionOverrides?: {
    submissionId?: string;
    sentiment?: string;
    confidence?: number;
    category?: string;
    rationale?: string;
    keyPhrases?: string[];
  }[];
  vendorOverrides?: {
    vendorId?: string;
    decision?: string;
    confidence?: number;
    rationale?: string;
  }[];
  backlog?: {
    id?: string;
    title?: string;
    priority?: string;
    category?: string;
  }[];
};

const SENTIMENTS = new Set<SentimentLabel>([
  'positive',
  'neutral',
  'negative',
  'needs_review',
]);

const DECISIONS = new Set([
  'renew',
  'renegotiate',
  'terminate',
  'needs_review',
]);
const PRIORITIES = new Set(['critical', 'high', 'medium', 'low']);
const CATEGORIES = new Set<string>(FEEDBACK_CATEGORIES);

function asSentiment(value: string | undefined): SentimentLabel | null {
  return value && SENTIMENTS.has(value as SentimentLabel)
    ? (value as SentimentLabel)
    : null;
}

function asCategory(value: string | undefined): FeedbackCategory | null {
  return value && CATEGORIES.has(value) ? (value as FeedbackCategory) : null;
}

function clampConfidence(value: number | undefined, fallback: number): number {
  if (typeof value !== 'number' || Number.isNaN(value)) return fallback;
  return Number(Math.min(0.96, Math.max(0.65, value)).toFixed(2));
}

/** Merge a small Gemini enrichment payload into deterministic analysis. */
export function applyGeminiEnrichment(
  base: OrganizationAnalysis,
  enrichment: EnrichmentPayload,
  modelId: string,
): OrganizationAnalysis {
  // ponytail: JSON clone — chart options must stay JSON-serializable (no ECharts formatter fns)
  const next: OrganizationAnalysis = JSON.parse(JSON.stringify(base));

  for (const override of enrichment.submissionOverrides ?? []) {
    if (!override.submissionId) continue;
    for (const vendor of next.vendors) {
      const submission = vendor.submissions.find(
        (s) => s.submissionId === override.submissionId,
      );
      if (!submission) continue;

      const sentiment = asSentiment(override.sentiment);
      if (sentiment) submission.sentiment = sentiment;
      submission.confidence = clampConfidence(
        override.confidence,
        submission.confidence,
      );
      const category = asCategory(override.category);
      if (category) submission.category = category;
      if (override.rationale?.trim()) {
        submission.detail.rationale = override.rationale.trim();
      }
      if (
        Array.isArray(override.keyPhrases) &&
        override.keyPhrases.length > 0
      ) {
        submission.detail.keyPhrases = override.keyPhrases
          .map((p) => String(p).trim())
          .filter(Boolean)
          .slice(0, 6);
      }
    }
  }

  for (const override of enrichment.vendorOverrides ?? []) {
    if (!override.vendorId) continue;
    const vendor = next.vendors.find((v) => v.vendorId === override.vendorId);
    if (!vendor) continue;
    if (override.decision && DECISIONS.has(override.decision)) {
      vendor.renewalRecommendation.decision =
        override.decision as typeof vendor.renewalRecommendation.decision;
    }
    vendor.renewalRecommendation.confidence = clampConfidence(
      override.confidence,
      vendor.renewalRecommendation.confidence,
    );
    if (override.rationale?.trim()) {
      vendor.renewalRecommendation.rationale = override.rationale.trim();
    }
  }

  if (Array.isArray(enrichment.backlog) && enrichment.backlog.length > 0) {
    next.organization.backlog = enrichment.backlog
      .filter((item) => item.title?.trim())
      .slice(0, 5)
      .map((item, index) => ({
        id: item.id?.trim() || `bl_${String(index + 1).padStart(2, '0')}`,
        title: item.title!.trim(),
        priority: (PRIORITIES.has(item.priority ?? '')
          ? item.priority
          : 'medium') as 'critical' | 'high' | 'medium' | 'low',
        category: (asCategory(item.category) ??
          'Performance') as FeedbackCategory,
        aiGenerated: true as const,
      }));
  }

  // Rebuild org pulse from possibly overridden submission sentiments
  const all = next.vendors.flatMap((v) => v.submissions);
  const pulse = {
    positive: all.filter((s) => s.sentiment === 'positive').length,
    neutral: all.filter((s) => s.sentiment === 'neutral').length,
    negative: all.filter((s) => s.sentiment === 'negative').length,
    needsReview: all.filter((s) => s.sentiment === 'needs_review').length,
    overallPositivePercent: 0,
  };
  pulse.overallPositivePercent = Math.round(
    (pulse.positive / (all.length || 1)) * 100,
  );
  next.organization.pulse = pulse;

  for (const vendor of next.vendors) {
    vendor.pulse = {
      positive: vendor.submissions.filter((s) => s.sentiment === 'positive')
        .length,
      neutral: vendor.submissions.filter((s) => s.sentiment === 'neutral')
        .length,
      negative: vendor.submissions.filter((s) => s.sentiment === 'negative')
        .length,
      needsReview: vendor.submissions.filter(
        (s) => s.sentiment === 'needs_review',
      ).length,
    };
    vendor.atRisk = vendor.pulse.negative >= vendor.pulse.positive;
  }

  next.meta = geminiEnrichedMeta(modelId);

  return next;
}
