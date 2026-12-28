import type { SentimentLabel } from '../../vendor-sentiment/api/types.js';

export type VendorFeedbackVendor = {
  id: string;
  name: string;
  code: string;
};

export type InternalReviewer = {
  id: string;
  name: string;
  email: string;
  department: string;
  jobTitle: string;
};

export type VendorFeedbackRequest = {
  id: string;
  clientOrganization: string;
  vendorId: string;
  vendorName: string;
  contractReference: string;
  title: string;
  reviewerIds: string[];
  createdAt: string;
  dueDate: string;
};

export type VendorFeedbackEntry = {
  id: string;
  requestId: string;
  clientOrganization: string;
  vendorId: string;
  vendorName: string;
  contractReference: string;
  reviewerId: string;
  reviewerName: string;
  reviewerDepartment: string;
  overallSatisfaction: number;
  vendorResponsiveness: number;
  areasOfConcern: string;
  comment: string;
  submittedAt: string;
  sentiment: SentimentLabel;
  confidence: number;
  category: string;
  rationale: string;
  keyPhrases: string[];
};

export type PendingFeedbackPrompt = {
  requestId: string;
  title: string;
  vendorName: string;
  contractReference: string;
  clientOrganization: string;
  dueDate: string;
};

export type CreateFeedbackRequestInput = {
  clientOrganization: string;
  vendorId: string;
  contractReference: string;
  title: string;
  reviewerIds: string[];
  dueDate: string;
};

export type SubmitFeedbackInput = {
  requestId: string;
  reviewerId: string;
  reviewerName: string;
  reviewerDepartment: string;
  overallSatisfaction: number;
  vendorResponsiveness: number;
  areasOfConcern: string;
  comment: string;
};

export type VendorFeedbackDashboard = {
  requests: VendorFeedbackRequest[];
  entries: VendorFeedbackEntry[];
  vendors: VendorFeedbackVendor[];
  pulse: {
    positive: number;
    neutral: number;
    negative: number;
    needsReview: number;
    overallPositivePercent: number;
  };
};
