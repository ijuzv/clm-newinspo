import { Card } from '@heroui/react';
import { useEffect, useRef, useState } from 'react';
import type {
  FieldResponse,
  SentimentLabel,
  VendorAnalysis,
} from '../api/types.js';
import { SentimentBadge } from './SentimentBadge.js';

const CONCERN_ALIASES: Record<string, string> = {
  ux: 'UX',
  ui: 'UX',
  usability: 'UX',
  performance: 'Performance',
  delay: 'Delay',
  delays: 'Delay',
  support: 'Support',
  'approval workflow': 'Approval Workflow',
  approval: 'Approval Workflow',
  workflow: 'Approval Workflow',
  'contract creation': 'Contract Creation',
  contract: 'Contract Creation',
  'budget management': 'Budget Management',
  pricing: 'Budget Management',
  budget: 'Budget Management',
  cost: 'Budget Management',
  reporting: 'Reporting',
  'integration issues': 'Integration Issues',
  integration: 'Integration Issues',
  api: 'Integration Issues',
  'enhancement requests': 'Enhancement Requests',
  enhancement: 'Enhancement Requests',
  'defects and bugs': 'Defects and Bugs',
  bugs: 'Defects and Bugs',
  bug: 'Defects and Bugs',
  defect: 'Defects and Bugs',
};

type AtRiskVendorCardsProps = {
  vendors: VendorAnalysis[];
  labels: {
    atRisk: string;
    confidence: string;
    daysToExpiry: string;
    criticalRisks: string;
    concerns: string;
    renewalStrengths: string;
    none: string;
    noneShort: string;
    decision: string;
    avgRating: string;
    avgConfidence: string;
    totalForms: string;
    rationale: string;
  };
};

function canonicalizeConcern(raw: string): string {
  const key = raw.trim().toLowerCase();
  if (!key) return raw.trim();
  return CONCERN_ALIASES[key] ?? raw.trim();
}

function concernsFromResponses(responses: FieldResponse[]): string[] {
  const field = responses.find(
    (r) =>
      r.fieldKey.includes('concern') ||
      r.type === 'multiselect' ||
      r.type === 'multicheckbox',
  );
  if (!field) return [];
  if (Array.isArray(field.displayValue) && field.displayValue.length > 0) {
    return field.displayValue.map(String);
  }
  if (Array.isArray(field.value)) return field.value.map(String);
  if (typeof field.value === 'string' && field.value.trim())
    return [field.value];
  return [];
}

function collectFeedbackPoints(
  vendor: VendorAnalysis,
  sentiments: SentimentLabel[],
  limit = 8,
): string[] {
  const seen = new Set<string>();
  const points: string[] = [];

  const add = (raw: string) => {
    const label = canonicalizeConcern(raw);
    if (!label) return;
    const key = label.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    points.push(label);
  };

  for (const sub of vendor.submissions) {
    if (!sentiments.includes(sub.sentiment)) continue;

    for (const item of concernsFromResponses(sub.responses)) {
      add(item);
    }
    if (sub.category) add(sub.category);
    for (const phrase of sub.detail.keyPhrases ?? []) {
      add(phrase);
    }
  }

  return points.slice(0, limit);
}

function renewalStrengths(vendor: VendorAnalysis): string[] {
  return collectFeedbackPoints(vendor, ['positive']);
}

function criticalRiskSignals(vendor: VendorAnalysis): string[] {
  return collectFeedbackPoints(vendor, ['negative', 'needs_review']);
}

function vendorInsights(vendor: VendorAnalysis) {
  const ratings = vendor.submissions
    .map((s) => s.starRating)
    .filter((r): r is number => r !== null);
  const avgRating =
    ratings.length > 0
      ? (ratings.reduce((a, b) => a + b, 0) / ratings.length).toFixed(1)
      : '—';

  const confidences = vendor.submissions.map((s) => s.confidence);
  const avgConfidence =
    confidences.length > 0
      ? `${Math.round((confidences.reduce((a, b) => a + b, 0) / confidences.length) * 100)}%`
      : '—';

  const decision = vendor.renewalRecommendation.decision
    .replace('_', ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());

  return {
    avgRating,
    avgConfidence,
    totalForms: vendor.submissions.length,
    decision,
  };
}

function FeedbackPoints({
  items,
  emptyLabel,
}: {
  items: string[];
  emptyLabel: string;
}) {
  if (items.length === 0) {
    return <p className="text-sm text-brand-ink/45">{emptyLabel}</p>;
  }
  return (
    <p className="text-sm leading-snug text-brand-ink">{items.join(', ')}</p>
  );
}

function SentimentConfidencePanel({
  dominant,
  confidencePct,
  atRisk,
  confidenceLabel,
  large = false,
}: {
  dominant: SentimentLabel;
  confidencePct: number;
  atRisk: boolean;
  confidenceLabel: string;
  large?: boolean;
}) {
  const barTone = atRisk
    ? 'bg-red-600 dark:bg-red-500'
    : 'bg-emerald-600 dark:bg-emerald-500';
  const barTrack = atRisk
    ? 'bg-red-100 dark:bg-red-950/50'
    : 'bg-emerald-100 dark:bg-emerald-950/50';

  if (large) {
    return (
      <div className="flex min-w-[200px] flex-col items-end gap-2">
        <div className="flex items-center gap-3">
          <SentimentBadge sentiment={dominant} className="text-sm" />
          <p className="text-sm font-medium text-brand-ink/80">
            {confidenceLabel}: {confidencePct}%
          </p>
        </div>
        <div
          className={`h-1.5 w-full overflow-hidden rounded-full ${barTrack}`}
        >
          <div
            className={`h-full rounded-full ${barTone}`}
            style={{ width: `${confidencePct}%` }}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <p className="text-xs font-medium text-brand-ink/70">
        {confidenceLabel}: {confidencePct}%
      </p>
      <div className={`h-1 w-24 overflow-hidden rounded-full ${barTrack}`}>
        <div
          className={`h-full rounded-full ${barTone}`}
          style={{ width: `${confidencePct}%` }}
        />
      </div>
    </div>
  );
}

function CompactVendorCard({
  vendor,
  labels,
}: {
  vendor: VendorAnalysis;
  labels: AtRiskVendorCardsProps['labels'];
}) {
  const dominant: SentimentLabel =
    vendor.submissions.length === 0
      ? 'needs_review'
      : vendor.pulse.negative >= vendor.pulse.positive
        ? 'negative'
        : 'positive';
  const confidencePct = Math.round(
    vendor.renewalRecommendation.confidence * 100,
  );
  const risks = criticalRiskSignals(vendor);

  return (
    <Card
      data-vendor-card
      className="w-[280px] shrink-0 gap-1 border border-brand-border bg-clm-surface p-4 shadow-sm"
    >
      <p className="font-semibold text-foreground">{vendor.vendorName}</p>
      <div className="mt-2 flex items-center justify-between gap-3">
        <SentimentBadge sentiment={dominant} />
        <SentimentConfidencePanel
          dominant={dominant}
          confidencePct={confidencePct}
          atRisk={vendor.atRisk}
          confidenceLabel={labels.confidence}
        />
      </div>
      <div className="mt-3">
        <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-brand-muted">
          {labels.concerns}
        </p>
        <p className="text-sm leading-snug text-brand-ink/80">
          {dominant === 'positive' || risks.length === 0
            ? labels.noneShort
            : risks.join(', ')}
        </p>
      </div>
      <p className="mt-3 text-xs text-brand-ink/45">
        {labels.daysToExpiry}: {vendor.daysUntilExpiry}
      </p>
    </Card>
  );
}

function ExpandedVendorCard({
  vendor,
  labels,
}: {
  vendor: VendorAnalysis;
  labels: AtRiskVendorCardsProps['labels'];
}) {
  const dominant: SentimentLabel =
    vendor.submissions.length === 0
      ? 'needs_review'
      : vendor.pulse.negative >= vendor.pulse.positive
        ? 'negative'
        : 'positive';
  const confidencePct = Math.round(
    vendor.renewalRecommendation.confidence * 100,
  );
  const strengths = renewalStrengths(vendor);
  const risks = criticalRiskSignals(vendor);
  const insights = vendorInsights(vendor);

  const kpis: { label: string; value: string; text?: boolean }[] = [
    { label: labels.totalForms, value: String(insights.totalForms) },
    { label: labels.avgRating, value: insights.avgRating },
    { label: labels.avgConfidence, value: insights.avgConfidence },
    { label: labels.decision, value: insights.decision, text: true },
    { label: labels.daysToExpiry, value: String(vendor.daysUntilExpiry) },
  ];

  return (
    <Card className="w-full gap-4 border border-brand-border bg-clm-surface p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="text-xl font-semibold text-foreground">
          {vendor.vendorName}
        </p>
        <SentimentConfidencePanel
          dominant={dominant}
          confidencePct={confidencePct}
          atRisk={vendor.atRisk}
          confidenceLabel={labels.confidence}
          large
        />
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {kpis.map((s) => (
          <div
            key={s.label}
            className="rounded-lg border border-brand-border bg-brand-hover px-3 py-2"
          >
            <p className="text-[11px] font-medium uppercase tracking-wide text-brand-muted">
              {s.label}
            </p>
            <p
              className={
                s.text
                  ? 'truncate text-sm font-semibold capitalize leading-snug text-foreground'
                  : 'text-xl font-bold tabular-nums text-foreground'
              }
              title={s.text ? s.value : undefined}
            >
              {s.value}
            </p>
          </div>
        ))}
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <div className="rounded-lg border border-brand-border bg-brand-hover/80 p-3">
          <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-brand-muted">
            {labels.renewalStrengths}
          </p>
          <FeedbackPoints items={strengths} emptyLabel={labels.none} />
        </div>

        <div className="rounded-lg border border-brand-border bg-brand-hover/80 p-3">
          <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-brand-muted">
            {labels.criticalRisks}
          </p>
          <FeedbackPoints items={risks} emptyLabel={labels.none} />
        </div>

        <div className="rounded-lg border border-brand-border bg-brand-hover/80 p-3">
          <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-brand-muted">
            {labels.rationale}
          </p>
          <p className="text-sm leading-snug text-brand-ink/80">
            {vendor.renewalRecommendation.rationale}
          </p>
        </div>
      </div>
    </Card>
  );
}

export function AtRiskVendorCards({ vendors, labels }: AtRiskVendorCardsProps) {
  if (vendors.length === 0) return null;

  const single = vendors.length === 1;
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [canPrev, setCanPrev] = useState(false);
  const [canNext, setCanNext] = useState(false);

  const updateScrollState = () => {
    const el = scrollerRef.current;
    if (!el) return;
    const { scrollLeft, scrollWidth, clientWidth } = el;
    setCanPrev(scrollLeft > 4);
    setCanNext(scrollLeft + clientWidth < scrollWidth - 4);
  };

  useEffect(() => {
    updateScrollState();
    const el = scrollerRef.current;
    if (!el) return;
    const onScroll = () => updateScrollState();
    el.addEventListener('scroll', onScroll, { passive: true });
    const ro = new ResizeObserver(updateScrollState);
    ro.observe(el);
    return () => {
      el.removeEventListener('scroll', onScroll);
      ro.disconnect();
    };
  }, [vendors]);

  const scrollByCard = (dir: -1 | 1) => {
    const el = scrollerRef.current;
    if (!el) return;
    const card = el.querySelector<HTMLElement>('[data-vendor-card]');
    const step = (card?.offsetWidth ?? 280) + 12;
    el.scrollBy({ left: dir * step, behavior: 'smooth' });
  };

  return (
    <div className="space-y-2">
      <h3 className="text-sm font-semibold text-foreground">{labels.atRisk}</h3>
      {single ? (
        <ExpandedVendorCard vendor={vendors[0]} labels={labels} />
      ) : (
        <div className="relative">
          <div
            ref={scrollerRef}
            className="flex gap-3 overflow-x-auto scroll-smooth pb-1 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
          >
            {vendors.map((v) => (
              <CompactVendorCard key={v.vendorId} vendor={v} labels={labels} />
            ))}
          </div>
          {canPrev && (
            <>
              <div
                aria-hidden
                className="pointer-events-none absolute inset-y-0 left-0 w-12 bg-gradient-to-r from-clm-canvas via-clm-canvas/80 to-transparent"
              />
              <button
                type="button"
                aria-label="Previous vendors"
                onClick={() => scrollByCard(-1)}
                className="absolute left-1 top-1/2 z-10 -translate-y-1/2 text-2xl leading-none text-foreground/70 hover:text-foreground"
              >
                ‹
              </button>
            </>
          )}
          {canNext && (
            <>
              <div
                aria-hidden
                className="pointer-events-none absolute inset-y-0 right-0 w-12 bg-gradient-to-l from-clm-canvas via-clm-canvas/80 to-transparent"
              />
              <button
                type="button"
                aria-label="Next vendors"
                onClick={() => scrollByCard(1)}
                className="absolute right-1 top-1/2 z-10 -translate-y-1/2 text-2xl leading-none text-foreground/70 hover:text-foreground"
              >
                ›
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
