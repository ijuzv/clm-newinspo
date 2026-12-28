export type SentimentLabel =
  | 'positive'
  | 'neutral'
  | 'negative'
  | 'needs_review';

export type FeedbackCategory =
  | 'UX'
  | 'Performance'
  | 'Approval Workflow'
  | 'Contract Creation'
  | 'Budget Management'
  | 'Reporting'
  | 'Integration Issues'
  | 'Enhancement Requests'
  | 'Defects and Bugs';

export type FieldResponse = {
  fieldKey: string;
  type: string;
  label: string;
  value: unknown;
  displayValue: string | string[] | boolean | null;
  redacted?: boolean;
};

export type SubmitterInfo = {
  submitterId: string;
  displayName: string;
  jobTitle: string;
  department: string;
};

export type SubmissionAnalysis = {
  submissionId: string;
  contractReference: string;
  vendorName: string;
  vendorId: string;
  submitter: SubmitterInfo;
  starRating: number | null;
  sentiment: SentimentLabel;
  confidence: number;
  category: FeedbackCategory;
  categorySource: 'ai';
  status: 'analyzed';
  submittedAt: string;
  detail: {
    rationale: string;
    keyPhrases: string[];
    clusterId: string | null;
  };
  responses: FieldResponse[];
};

export type PulseCounts = {
  positive: number;
  neutral: number;
  negative: number;
  needsReview: number;
  overallPositivePercent: number;
};

export type VendorAnalysis = {
  vendorId: string;
  vendorName: string;
  contractReference: string;
  expiryDate: string;
  daysUntilExpiry: number;
  pulse: Omit<PulseCounts, 'overallPositivePercent'>;
  renewalRecommendation: {
    decision: 'renew' | 'renegotiate' | 'terminate' | 'needs_review';
    confidence: number;
    rationale: string;
    aiGenerated: true;
  };
  atRisk: boolean;
  pendingCount: number;
  submissions: SubmissionAnalysis[];
};

export type OrganizationAnalysis = {
  meta: {
    aiGenerated: boolean;
    advisory: boolean;
    modelId: string;
    promptVersion: string;
    analyzedAt: string;
    cached: boolean;
  };
  organization: {
    pulse: PulseCounts;
    widgets: {
      userSatisfactionScore: number;
      topUserRequests: {
        category: FeedbackCategory;
        count: number;
        theme: string;
      }[];
      openIssuesByCategory: Partial<Record<FeedbackCategory, number>>;
      themesIdentified: { count: number; top: string[] };
      monthlyImprovementTrends: {
        month: string;
        volume: number;
        avgSentiment: number;
      }[];
      featureAdoptionRate: null;
      manualEffortReduction: null;
      averageProcessingTime: null;
    };
    clusters: {
      clusterId: string;
      label: string;
      category: FeedbackCategory;
      submissionIds: string[];
    }[];
    rootCauses: {
      clusterId: string;
      hypothesis: string;
      category: FeedbackCategory;
    }[];
    backlog: {
      id: string;
      title: string;
      priority: 'critical' | 'high' | 'medium' | 'low';
      category: FeedbackCategory;
      aiGenerated: true;
    }[];
    charts: {
      vendorSentimentBar: Record<string, unknown>;
      departmentSentimentBar: Record<string, unknown>;
      categoryDonut: Record<string, unknown>;
    };
  };
  vendors: VendorAnalysis[];
  filters: {
    vendors: { id: string; name: string }[];
    departments: string[];
    sentiments: SentimentLabel[];
    categories: FeedbackCategory[];
  };
};

export type SentimentFilters = {
  vendorId: string | null;
  department: string | null;
  sentiment: SentimentLabel | null;
  category: FeedbackCategory | null;
};
