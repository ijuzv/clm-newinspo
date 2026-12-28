import { dateOnlyIso } from '../rfp-deadline.js';

export type RfpTypedRowInput = {
  rfpName: string | null;
  rfpNumber: string | null;
  rfpCategory: string | null;
  rfpType: string | null;
  priority: string | null;
  description: string | null;
  scopeOfWork: string | null;
  businessRequirements: string | null;
  expectedDeliverables: string | null;
  requiredServices: string | null;
  expectedOutcomes: string | null;
  requesterName: string | null;
  requesterEmail: string | null;
  department: string | null;
  submissionStartDate: Date | null;
  submissionDeadline: Date | null;
  evaluationStartDate: Date | null;
  budgetType: string | null;
  maximumBudget: { toString(): string } | null;
  currency: string | null;
  taxIncluded: boolean | null;
  rfpStatus: string | null;
  evaluationComments: string | null;
  isEvaluationCriteriaEnabled: boolean | null;
  proposalTemplateId: string | null;
  evaluationTemplateId: string | null;
};

export type RfpDetailSummary = {
  rfpName: string | null;
  rfpNumber: string | null;
  rfpCategory: string | null;
  rfpType: string | null;
  priority: string | null;
  description: string | null;
  requesterName: string | null;
  requesterEmail: string | null;
  department: string | null;
  budgetType: string | null;
  maximumBudget: string | null;
  currency: string | null;
  taxIncluded: boolean | null;
  rfpStatus: string | null;
  evaluationComments: string | null;
  isEvaluationCriteriaEnabled: boolean | null;
  proposalTemplateId: string | null;
  evaluationTemplateId: string | null;
};

export type RfpDetailRequirements = {
  scopeOfWork: string | null;
  businessRequirements: string | null;
  expectedDeliverables: string | null;
  requiredServices: string | null;
  expectedOutcomes: string | null;
};

export type RfpDetailTimeline = {
  submissionStartDate: string | null;
  submissionDeadline: string | null;
  evaluationStartDate: string | null;
};

function dateOnlyOrNull(value: Date | null | undefined): string | null {
  return value ? dateOnlyIso(value) : null;
}

function decimalOrNull(
  value: { toString(): string } | null | undefined,
): string | null {
  return value == null ? null : value.toString();
}

export function toRfpTypedDetail(row: RfpTypedRowInput): {
  summary: RfpDetailSummary;
  requirements: RfpDetailRequirements;
  timeline: RfpDetailTimeline;
} {
  return {
    summary: {
      rfpName: row.rfpName,
      rfpNumber: row.rfpNumber,
      rfpCategory: row.rfpCategory,
      rfpType: row.rfpType,
      priority: row.priority,
      description: row.description,
      requesterName: row.requesterName,
      requesterEmail: row.requesterEmail,
      department: row.department,
      budgetType: row.budgetType,
      maximumBudget: decimalOrNull(row.maximumBudget),
      currency: row.currency,
      taxIncluded: row.taxIncluded,
      rfpStatus: row.rfpStatus,
      evaluationComments: row.evaluationComments,
      isEvaluationCriteriaEnabled: row.isEvaluationCriteriaEnabled,
      proposalTemplateId: row.proposalTemplateId,
      evaluationTemplateId: row.evaluationTemplateId,
    },
    requirements: {
      scopeOfWork: row.scopeOfWork,
      businessRequirements: row.businessRequirements,
      expectedDeliverables: row.expectedDeliverables,
      requiredServices: row.requiredServices,
      expectedOutcomes: row.expectedOutcomes,
    },
    timeline: {
      submissionStartDate: dateOnlyOrNull(row.submissionStartDate),
      submissionDeadline: dateOnlyOrNull(row.submissionDeadline),
      evaluationStartDate: dateOnlyOrNull(row.evaluationStartDate),
    },
  };
}
