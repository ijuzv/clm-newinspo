import type { WorkflowRuleGroup } from '../engine-core/types.js';
import { createRuleGroup } from '../engine-core/types.js';

export type ApproverType =
  | 'role'
  | 'department_role'
  | 'specific_user'
  | 'group'
  | 'manager_hierarchy'
  | 'dynamic_user_field'
  | 'dynamic_department_field';

export type DuplicatePolicy = 'keep_first' | 'merge';

export const DUPLICATE_POLICY_LABELS: Record<DuplicatePolicy, string> = {
  keep_first: 'Keep first occurrence',
  merge: 'Keep all occurrences',
};
export type FinalPosition = 'default' | 'move_to_end' | 'fixed';
export type RoleResolutionMode =
  | 'single_approver'
  | 'any_from_role'
  | 'all_from_role'
  | 'department_specific';

export type RejectBehavior =
  | 'end_workflow'
  | 'return_to_submitter'
  | 'return_to_step'
  | 'skip_to_step';

export interface RejectPolicy {
  behavior: RejectBehavior;
  targetStepId?: string;
  notifySubmitter?: boolean;
  notifyApprover?: boolean;
  commentRequired?: boolean;
}

/** @deprecated Prefer notifyTargets — kept for older saved workflows. */
export type AutomationParty =
  | 'doer'
  | 'submitter'
  | 'doer_and_submitter'
  | 'role'
  | 'specific_user';

export type NotifyTarget = 'requestor' | 'next_level_approvers';

export interface StepAutomation {
  /** Mail notification on/off for this step. */
  mailNotification?: boolean;
  /** Who is notified (requestor / next-level approvers). */
  notifyTargets?: NotifyTarget[];
  /** @deprecated Prefer notifyTargets. */
  notifyTo?: AutomationParty;
  notifyRoleCode?: string;
  notifyUserId?: string;
  /** Require digital signature at this step. */
  digitalSign?: boolean;
  /** Require a witness when digitalSign is true. */
  witness?: boolean;
  /** @deprecated Prefer witness-only e-sign UI. */
  signers?: AutomationParty;
  signerRoleCode?: string;
  signerUserId?: string;
}

export type GroupApproverMode = 'anyone' | 'everyone' | 'majority';
export type SlaMissAction = 'auto_approve' | 'escalate_reporting_manager';
export type ReferbackResume = 'resume' | 'restart';
export type SlaDurationUnit = 'minutes' | 'hours' | 'days';

/** Convert designer SLA duration to hours for the compile graph. */
export function slaDurationToHours(
  duration: number,
  unit: SlaDurationUnit = 'hours',
): number {
  if (!Number.isFinite(duration) || duration <= 0) return 48;
  if (unit === 'minutes') return Math.max(duration / 60, 1 / 60);
  if (unit === 'days') return duration * 24;
  return duration;
}

/** Step action preferences — UI + JSON; only slaHours / reject sync affect compile today. */
export interface StepActionConfig {
  delegation?: {
    /** When true, the doer may pick a delegate at runtime. */
    enabled: boolean;
  };
  approve?: {
    slaEnabled?: boolean;
    slaDuration?: number;
    slaUnit?: SlaDurationUnit;
    /** Derived / legacy — preferred over computing at compile when set. */
    slaHours?: number;
    onSlaMiss?: SlaMissAction;
    groupApprover?: GroupApproverMode;
    commentsRequired?: boolean;
    questionnaireRequired?: boolean;
    questionnaireFormId?: string;
  };
  reject?: {
    /** When true → stopOnReject + end_workflow. */
    endEntireFlow?: boolean;
    commentsRequired?: boolean;
    questionnaireRequired?: boolean;
    questionnaireFormId?: string;
  };
  referback?: {
    /** Send back to requester — defaults to true when referback is used. */
    enabled?: boolean;
    resumeMode?: ReferbackResume;
    commentsRequired?: boolean;
  };
}

export interface ApproverConfig {
  roleCode?: string;
  /** userAccess.roles id — preferred for persistence when known. */
  roleId?: string;
  userId?: string;
  groupCode?: string;
  hierarchyLevel?: number;
  userFieldId?: string;
  departmentFieldId?: string;
  departmentSource?: 'requester' | 'form_field' | 'fixed';
  departmentId?: string;
  resolutionMode?: RoleResolutionMode;
}

export interface MetadataWorkflowStep {
  id: string;
  sequence: number;
  name: string;
  approverType: ApproverType;
  approverConfig: ApproverConfig;
  priority: number;
  stopOnReject: boolean;
  enabled: boolean;
  includeWhen?: WorkflowRuleGroup;
  finalPosition?: FinalPosition;
  slaHours?: number;
  rejectPolicy?: RejectPolicy;
  /** Optional notify / e-sign preferences — does not affect approval graph compile. */
  automation?: StepAutomation;
  /** Delegation / approve / reject / referback — mostly UI-only this pass. */
  action?: StepActionConfig;
}

export interface MetadataWorkflow {
  version: 1;
  steps: MetadataWorkflowStep[];
  duplicatePolicy: DuplicatePolicy;
}

export const APPROVER_TYPE_LABELS: Record<ApproverType, string> = {
  role: 'Role',
  department_role: 'Role in department',
  specific_user: 'Specific user',
  group: 'Approval group',
  manager_hierarchy: 'Reporting manager',
  dynamic_user_field: 'User from form field',
  dynamic_department_field: 'Role in form department',
};

export function createStepId(): string {
  return `mstep_${Math.random().toString(36).slice(2, 10)}`;
}

export function defaultMetadataStep(
  partial?: Partial<MetadataWorkflowStep>,
): MetadataWorkflowStep {
  const {
    action: actionPartial,
    automation: automationPartial,
    ...restPartial
  } = partial ?? {};

  return {
    id: createStepId(),
    sequence: 1,
    name: 'Approval',
    approverType: 'role',
    approverConfig: {},
    priority: 0,
    stopOnReject: true,
    enabled: true,
    slaHours: 48,
    ...restPartial,
    action: {
      delegation: {
        enabled: true,
        ...actionPartial?.delegation,
      },
      ...(actionPartial?.approve
        ? { approve: { ...actionPartial.approve } }
        : {}),
      reject: {
        endEntireFlow: true,
        commentsRequired: true,
        ...actionPartial?.reject,
      },
      referback: {
        enabled: true,
        resumeMode: 'resume',
        commentsRequired: true,
        ...actionPartial?.referback,
      },
    },
    automation: {
      ...automationPartial,
      mailNotification: automationPartial?.mailNotification ?? true,
      notifyTargets: [
        ...(automationPartial?.notifyTargets ?? [
          'requestor',
          'next_level_approvers',
        ]),
      ],
    },
  };
}

export function defaultMetadataWorkflow(): MetadataWorkflow {
  return { version: 1, steps: [], duplicatePolicy: 'keep_first' };
}

export function normalizeMetadataWorkflow(
  input: unknown,
): MetadataWorkflow | null {
  if (!input || typeof input !== 'object') return null;
  const w = input as MetadataWorkflow;
  if (w.version !== 1 || !Array.isArray(w.steps)) return null;
  return {
    version: 1,
    duplicatePolicy: w.duplicatePolicy ?? 'keep_first',
    steps: w.steps.map((s, i) => {
      // Don't inject create-time action/automation defaults onto saved steps.
      const {
        action: _a,
        automation: _auto,
        id: generatedId,
        ...base
      } = defaultMetadataStep();
      return {
        ...base,
        ...s,
        id: s.id || generatedId,
        sequence: s.sequence ?? i + 1,
      };
    }),
  };
}

export function resequenceSteps(
  steps: MetadataWorkflowStep[],
): MetadataWorkflowStep[] {
  return steps.map((s, i) => ({ ...s, sequence: i + 1 }));
}

export function emptyRuleGroup(): WorkflowRuleGroup {
  return createRuleGroup();
}

/** Sync Action reject/referback/SLA onto legacy compile fields. */
export function syncStepActionCompileFields(
  step: MetadataWorkflowStep,
): MetadataWorkflowStep {
  const action = step.action;
  if (!action) return step;

  let next: MetadataWorkflowStep = { ...step };
  const approve = action.approve;
  if (approve?.slaEnabled) {
    const hours = slaDurationToHours(
      approve.slaDuration ?? approve.slaHours ?? 48,
      approve.slaUnit ?? 'hours',
    );
    next = {
      ...next,
      slaHours: hours,
      action: {
        ...action,
        approve: { ...approve, slaHours: hours },
      },
    };
  } else if (approve?.slaHours != null) {
    next = { ...next, slaHours: approve.slaHours };
  }

  const currentAction = next.action ?? action;
  // Reject and refer-back are independent actions — sync reject compile fields only from reject.
  if (currentAction.reject?.endEntireFlow === false) {
    next = {
      ...next,
      stopOnReject: false,
      rejectPolicy: {
        ...next.rejectPolicy,
        behavior: 'return_to_submitter',
        commentRequired: currentAction.reject?.commentsRequired,
      },
    };
  } else {
    next = {
      ...next,
      stopOnReject: true,
      rejectPolicy: {
        ...next.rejectPolicy,
        behavior: 'end_workflow',
        commentRequired: currentAction.reject?.commentsRequired,
      },
    };
  }

  return next;
}

export type StepValidationIssue = { code: string; message: string };

/** Soft validation for the designer (does not block save unless callers choose to). */
export function validateMetadataStep(
  step: MetadataWorkflowStep,
): StepValidationIssue[] {
  const issues: StepValidationIssue[] = [];
  if (step.approverType !== 'role' || !step.approverConfig.roleCode) {
    issues.push({
      code: 'DOER_ROLE_REQUIRED',
      message: 'Select a role as the doer.',
    });
  }
  const approve = step.action?.approve;
  if (approve?.questionnaireRequired && !approve.questionnaireFormId) {
    issues.push({
      code: 'APPROVE_QUESTIONNAIRE_FORM',
      message: 'Select a form template for the approve questionnaire.',
    });
  }
  const reject = step.action?.reject;
  if (reject?.questionnaireRequired && !reject.questionnaireFormId) {
    issues.push({
      code: 'REJECT_QUESTIONNAIRE_FORM',
      message: 'Select a form template for the reject questionnaire.',
    });
  }
  if (
    approve?.slaEnabled &&
    approve.onSlaMiss === 'escalate_reporting_manager'
  ) {
    // informational — hierarchy must exist at runtime
  }
  const auto = step.automation;
  if (auto?.mailNotification && !auto.notifyTargets?.length) {
    issues.push({
      code: 'NOTIFY_RECIPIENT',
      message: 'Select at least one notification recipient.',
    });
  }
  if (auto?.witness && !auto.digitalSign) {
    issues.push({
      code: 'WITNESS_REQUIRES_ESIGN',
      message: 'Witness requires E-Sign to be enabled.',
    });
  }
  return issues;
}
