export const FEEDBACK_CATEGORIES = [
  'UX',
  'Performance',
  'Approval Workflow',
  'Contract Creation',
  'Budget Management',
  'Reporting',
  'Integration Issues',
  'Enhancement Requests',
  'Defects and Bugs',
] as const;

export type FeedbackCategory = (typeof FEEDBACK_CATEGORIES)[number];

const CATEGORY_KEYWORDS: Record<FeedbackCategory, string[]> = {
  UX: ['ux', 'ui', 'interface', 'usability', 'navigation', 'confusing'],
  Performance: ['delay', 'slow', 'performance', 'speed', 'latency', 'timeout'],
  'Approval Workflow': ['approval', 'workflow', 'sign-off', 'escalation'],
  'Contract Creation': ['contract', 'creation', 'draft', 'template'],
  'Budget Management': ['pricing', 'budget', 'cost', 'invoice', 'expensive'],
  Reporting: ['report', 'dashboard', 'analytics', 'export'],
  'Integration Issues': ['integration', 'api', 'sync', 'oracle', 'connect'],
  'Enhancement Requests': ['enhancement', 'feature', 'improvement', 'wish'],
  'Defects and Bugs': ['bug', 'defect', 'error', 'broken', 'crash'],
};

export function inferCategory(
  text: string,
  concernValues: string[] = [],
): FeedbackCategory {
  const haystack = `${text} ${concernValues.join(' ')}`.toLowerCase();
  let best: FeedbackCategory = 'Performance';
  let bestScore = 0;

  for (const category of FEEDBACK_CATEGORIES) {
    const score = CATEGORY_KEYWORDS[category].filter((kw) =>
      haystack.includes(kw),
    ).length;
    if (score > bestScore) {
      bestScore = score;
      best = category;
    }
  }

  return best;
}
