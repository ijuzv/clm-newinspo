/**
 * Shared workflow / submission status constants.
 * Use these everywhere instead of magic strings.
 *
 * Full cross-layer mapping: docs/status-vocabulary.md
 */

export const WORKFLOW_SETUP_STATUS = {
  DRAFT: 'draft',
  PUBLISHED: 'published',
} as const;

export type WorkflowSetupStatus =
  (typeof WORKFLOW_SETUP_STATUS)[keyof typeof WORKFLOW_SETUP_STATUS];

export const WORKFLOW_SETUP_STATUSES = Object.values(WORKFLOW_SETUP_STATUS);

/** Filter used when starting a run from a form submission. */
export const WORKFLOW_SETUP_RUNTIME = {
  status: WORKFLOW_SETUP_STATUS.PUBLISHED,
  isActive: true,
} as const;

export const WORKFLOW_LEVEL_APPROVER_TYPE = {
  /** Role match only — no requester department on submissionApprovals. */
  ROLE_BASED: 'role_based',
  DEPARTMENT_BASED: 'department_based',
  REPORTING_MANAGER: 'reporting_manager',
} as const;

export type WorkflowLevelApproverType =
  (typeof WORKFLOW_LEVEL_APPROVER_TYPE)[keyof typeof WORKFLOW_LEVEL_APPROVER_TYPE];

export const SUBMISSION_APPROVAL_STATUS = {
  PENDING: 'pending',
  UPCOMING: 'upcoming',
  APPROVED: 'approved',
  /** V47 CHECK on submissionApprovals / subset — was 'reject' before V47. */
  REJECT: 'rejected',
  /** DB spelling (V33 check) — do not rename to refer_back. */
  REFER_BACK: 'referback',
  /** Level waiting on DocuSeal signing (V41 check). */
  ESIGN_INITIATED: 'esign-initiated',
} as const;

export type SubmissionApprovalStatus =
  (typeof SUBMISSION_APPROVAL_STATUS)[keyof typeof SUBMISSION_APPROVAL_STATUS];

export const FORM_SUBMISSION_STATUS = {
  DRAFT: 'draft',
  SUBMITTED: 'submitted',
  PENDING: 'pending',
  REVIEW: 'review',
  APPROVED: 'approved',
  REJECTED: 'rejected',
  /** DB spelling (V17 check) — do not rename. */
  REFERBACK: 'referback',
  ESIGN_INITIATED: 'esign-initiated',
  COMPLETED: 'completed',
  /** V49 DB check — terminal status after manual counterparty signed doc upload. */
  EXECUTED: 'executed',
} as const;

/** How a form submission row was created. Default `form` = New Contract. */
export const FORM_SUBMISSION_SOURCE = {
  FORM: 'form',
  EXCEL_IMPORT: 'import',
} as const;

export type FormSubmissionSource =
  (typeof FORM_SUBMISSION_SOURCE)[keyof typeof FORM_SUBMISSION_SOURCE];

export type FormSubmissionStatus =
  (typeof FORM_SUBMISSION_STATUS)[keyof typeof FORM_SUBMISSION_STATUS];

export const GROUP_APPROVAL_RESOLUTION = {
  ANYONE: 'anyone',
  EVERYONE: 'everyone',
  MAJORITY: 'majority',
} as const;

export type GroupApprovalResolution =
  (typeof GROUP_APPROVAL_RESOLUTION)[keyof typeof GROUP_APPROVAL_RESOLUTION];

export const SLA_UNIT = {
  HOURS: 'hours',
  DAYS: 'days',
  WEEKS: 'weeks',
} as const;

export type SlaUnit = (typeof SLA_UNIT)[keyof typeof SLA_UNIT];

export const REFERBACK_REINITIATE_FLOW = {
  RESUME: 'resume',
  RESTART: 'restart',
} as const;

export type ReferbackReinitiateFlow =
  (typeof REFERBACK_REINITIATE_FLOW)[keyof typeof REFERBACK_REINITIATE_FLOW];

export const BUSINESS_CONDITION_OPERATOR = {
  EQUALS: 'equals',
  NOT_EQUALS: 'not_equals',
  LESS_THAN: 'less_than',
  LESS_THAN_EQUALS: 'less_than_equals',
  GREATER_THAN: 'greater_than',
  GREATER_THAN_EQUALS: 'greater_than_equals',
  CONTAINS: 'contains',
  NOT_CONTAINS: 'not_contains',
  EXISTS: 'exists',
  MISSING: 'missing',
} as const;

export type BusinessConditionOperator =
  (typeof BUSINESS_CONDITION_OPERATOR)[keyof typeof BUSINESS_CONDITION_OPERATOR];

/** How multiple conditions on one level combine at submit. */
export const CONDITION_MATCH = {
  ALL: 'all',
  ANY: 'any',
} as const;

export type ConditionMatch =
  (typeof CONDITION_MATCH)[keyof typeof CONDITION_MATCH];

export function isWorkflowSetupStatus(
  value: unknown,
): value is WorkflowSetupStatus {
  return (
    typeof value === 'string' &&
    (WORKFLOW_SETUP_STATUSES as string[]).includes(value)
  );
}
