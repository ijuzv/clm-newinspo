import type { SentimentLabel } from '../../vendor-sentiment/api/types.js';

export type FeedbackFormValues = {
  overallSatisfaction: number;
  vendorResponsiveness: number;
  areasOfConcern: string;
  comment: string;
};

export type FeedbackAnalysis = {
  sentiment: SentimentLabel;
  confidence: number;
  category: string;
  rationale: string;
  keyPhrases: string[];
};

/** ponytail: keyword heuristic for mock UI; production uses AI Insights backend */
export function analyzeFeedback(values: FeedbackFormValues): FeedbackAnalysis {
  const { overallSatisfaction, vendorResponsiveness, areasOfConcern, comment } =
    values;
  const text = `${areasOfConcern} ${comment}`.toLowerCase();
  const negativeWords = [
    'slow',
    'delay',
    'delays',
    'poor',
    'bad',
    'issue',
    'missed',
    'unreliable',
    'expensive',
    'pricing',
  ];
  const positiveWords = [
    'great',
    'excellent',
    'responsive',
    'reliable',
    'smooth',
    'helpful',
    'on time',
    'strong',
  ];

  let score = overallSatisfaction >= 4 ? 1 : overallSatisfaction <= 2 ? -1 : 0;
  if (vendorResponsiveness <= 2) score -= 2;
  else if (vendorResponsiveness >= 4) score += 1;

  for (const w of negativeWords) {
    if (text.includes(w)) score -= 1;
  }
  for (const w of positiveWords) {
    if (text.includes(w)) score += 1;
  }

  let sentiment: SentimentLabel;
  if (score >= 2) sentiment = 'positive';
  else if (score <= -2) sentiment = 'negative';
  else if (overallSatisfaction === 3 || text.length < 12)
    sentiment = 'needs_review';
  else sentiment = 'neutral';

  const confidence = Math.min(
    0.95,
    0.6 +
      Math.min(comment.length, 120) / 250 +
      Math.abs(score) * 0.06 +
      (vendorResponsiveness <= 2 ? 0.12 : 0),
  );

  let category = 'Enhancement Requests';
  if (text.includes('approval') || text.includes('workflow')) {
    category = 'Approval Workflow';
  } else if (text.includes('report')) category = 'Reporting';
  else if (text.includes('integrat')) category = 'Integration Issues';
  else if (text.includes('bug') || text.includes('defect')) {
    category = 'Defects and Bugs';
  } else if (
    text.includes('budget') ||
    text.includes('cost') ||
    text.includes('pricing')
  ) {
    category = 'Budget Management';
  } else if (
    text.includes('performance') ||
    text.includes('slow') ||
    text.includes('delay')
  ) {
    category = 'Performance';
  }

  const fromAreas = areasOfConcern
    .split(/[,;]+/)
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  const fromComment = comment
    .split(/\W+/)
    .map((t) => t.trim().toLowerCase())
    .filter((t) => t.length > 3);
  const merged = [...new Set([...fromAreas, ...fromComment])];
  const keyPhrases =
    merged.length > 0 ? merged.slice(0, 8) : ['general feedback'];

  const rationale = `Analysis based on satisfaction, responsiveness (${vendorResponsiveness}/5), and feedback text.`;

  return {
    sentiment,
    confidence: Math.round(confidence * 100) / 100,
    category,
    rationale,
    keyPhrases,
  };
}

if (import.meta.env?.MODE === 'development') {
  const sample = analyzeFeedback({
    overallSatisfaction: 2,
    vendorResponsiveness: 2,
    areasOfConcern: 'delays, support, pricing',
    comment: 'Frequent delays on deliveries and slow support response times.',
  });
  console.assert(
    sample.sentiment === 'negative' && sample.keyPhrases.length > 0,
  );
}
