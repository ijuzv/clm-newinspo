/**
 * Static workflow definitions by reimbursement type.
 * Swap this module for Workflow Builder API responses later.
 */
import type { ReimbursementType, WorkflowStep } from './types.js';

export type WorkflowStepDef = {
  code: string;
  name: string;
  role: string;
  /** Display name for the simulated approver */
  defaultApprover: string;
};

export type WorkflowDefinition = {
  type: ReimbursementType;
  steps: WorkflowStepDef[];
};

/** Manager → Finance for most types; Training adds Department Head. */
export const REIMBURSEMENT_WORKFLOWS: Record<
  ReimbursementType,
  WorkflowDefinition
> = {
  TRAVEL: {
    type: 'TRAVEL',
    steps: [
      {
        code: 'MANAGER',
        name: 'Manager Approval',
        role: 'Manager',
        defaultApprover: 'Sarah Manager',
      },
      {
        code: 'FINANCE',
        name: 'Finance Approval',
        role: 'Finance',
        defaultApprover: 'Alex Finance',
      },
    ],
  },
  ACCOMMODATION: {
    type: 'ACCOMMODATION',
    steps: [
      {
        code: 'MANAGER',
        name: 'Manager Approval',
        role: 'Manager',
        defaultApprover: 'Sarah Manager',
      },
      {
        code: 'FINANCE',
        name: 'Finance Approval',
        role: 'Finance',
        defaultApprover: 'Alex Finance',
      },
    ],
  },
  MEALS: {
    type: 'MEALS',
    steps: [
      {
        code: 'MANAGER',
        name: 'Manager Approval',
        role: 'Manager',
        defaultApprover: 'Sarah Manager',
      },
      {
        code: 'FINANCE',
        name: 'Finance Approval',
        role: 'Finance',
        defaultApprover: 'Alex Finance',
      },
    ],
  },
  TRANSPORTATION: {
    type: 'TRANSPORTATION',
    steps: [
      {
        code: 'MANAGER',
        name: 'Manager Approval',
        role: 'Manager',
        defaultApprover: 'Sarah Manager',
      },
      {
        code: 'FINANCE',
        name: 'Finance Approval',
        role: 'Finance',
        defaultApprover: 'Alex Finance',
      },
    ],
  },
  TRAINING_CERTIFICATION: {
    type: 'TRAINING_CERTIFICATION',
    steps: [
      {
        code: 'MANAGER',
        name: 'Manager Approval',
        role: 'Manager',
        defaultApprover: 'Sarah Manager',
      },
      {
        code: 'DEPT_HEAD',
        name: 'Department Head Approval',
        role: 'Department Head',
        defaultApprover: 'Jordan Head',
      },
      {
        code: 'FINANCE',
        name: 'Finance Approval',
        role: 'Finance',
        defaultApprover: 'Alex Finance',
      },
    ],
  },
  OTHER: {
    type: 'OTHER',
    steps: [
      {
        code: 'MANAGER',
        name: 'Manager Approval',
        role: 'Manager',
        defaultApprover: 'Sarah Manager',
      },
      {
        code: 'FINANCE',
        name: 'Finance Approval',
        role: 'Finance',
        defaultApprover: 'Alex Finance',
      },
    ],
  },
};

export function getWorkflowDefinition(
  type: ReimbursementType,
): WorkflowDefinition {
  return REIMBURSEMENT_WORKFLOWS[type];
}

/** Build runtime steps for a new submission (first step CURRENT). */
export function buildWorkflowSteps(type: ReimbursementType): WorkflowStep[] {
  const def = getWorkflowDefinition(type);
  return def.steps.map((step, index) => ({
    id: `ws_${step.code.toLowerCase()}_${index}`,
    code: step.code,
    name: step.name,
    role: step.role,
    approverName: step.defaultApprover,
    status: index === 0 ? ('CURRENT' as const) : ('PENDING' as const),
    completedAt: null,
    comment: null,
  }));
}
