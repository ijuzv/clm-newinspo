import type { FeedbackCategory } from './feedback-categories.js';

export type { FeedbackCategory };

export type SentimentLabel =
  | 'positive'
  | 'neutral'
  | 'negative'
  | 'needs_review';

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

export type FeedbackSubmission = {
  submissionId: string;
  submittedAt: string;
  submitter: SubmitterInfo;
  responses: FieldResponse[];
};

export type FormFieldDefinition = {
  fieldKey: string;
  type: string;
  label: string;
  options?: { label: string; value: string }[];
  min?: number;
  max?: number;
};

export type VendorFeedbackBundle = {
  vendorContext: {
    vendorId: string;
    vendorName: string;
    contractId: string;
    contractReference: string;
    expiryDate: string;
    daysUntilExpiry: number;
    contractValueRange: string;
  };
  campaign: {
    invitedCount: number;
    submittedCount: number;
    pendingCount: number;
    targetDepartments: string[];
  };
  formDefinition: {
    formId: string;
    formTitle: string;
    fields: FormFieldDefinition[];
  };
  submissions: FeedbackSubmission[];
};

export type OrganizationFeedbackBundle = {
  meta: {
    bundleVersion: string;
    locale: string;
    organizationId: string;
    generatedAt: string;
  };
  vendors: VendorFeedbackBundle[];
};

export type PulseCounts = {
  positive: number;
  neutral: number;
  negative: number;
  needsReview: number;
  overallPositivePercent: number;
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

export type FeedbackCluster = {
  clusterId: string;
  label: string;
  category: FeedbackCategory;
  submissionIds: string[];
};

export type RootCauseItem = {
  clusterId: string;
  hypothesis: string;
  category: FeedbackCategory;
};

export type BacklogItem = {
  id: string;
  title: string;
  priority: 'critical' | 'high' | 'medium' | 'low';
  category: FeedbackCategory;
  aiGenerated: true;
};

export type RenewalRecommendation = {
  decision: 'renew' | 'renegotiate' | 'terminate' | 'needs_review';
  confidence: number;
  rationale: string;
  aiGenerated: true;
};

export type VendorAnalysis = {
  vendorId: string;
  vendorName: string;
  contractReference: string;
  expiryDate: string;
  daysUntilExpiry: number;
  pulse: Omit<PulseCounts, 'overallPositivePercent'>;
  renewalRecommendation: RenewalRecommendation;
  atRisk: boolean;
  /** Feedback forms still draft/pending for this vendor (from DB when available). */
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
    clusters: FeedbackCluster[];
    rootCauses: RootCauseItem[];
    backlog: BacklogItem[];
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
