import { parseMetadataWorkflow } from './metadata/compile.js';
import { approverSummary } from './metadata/approver.js';
import type { MetadataWorkflow } from './metadata/types.js';
import type { WorkflowDefinition } from './workflow-types.js';

export interface WorkflowValidationIssue {
  level: 'error' | 'warning';
  message: string;
}

export interface WorkflowValidationResult {
  valid: boolean;
  issues: WorkflowValidationIssue[];
}

export function validateWorkflow(
  definition: WorkflowDefinition,
): WorkflowValidationResult {
  const issues: WorkflowValidationIssue[] = [];
  const metadata = parseMetadataWorkflow(definition);

  if (!metadata.steps.length) {
    issues.push({
      level: 'error',
      message: 'Add at least one approval step before publishing.',
    });
  }

  for (const step of metadata.steps) {
    if (!step.enabled) continue;
    if (step.approverType === 'specific_user' && !step.approverConfig.userId) {
      issues.push({
        level: 'error',
        message: `Step "${step.name}" requires a selected user.`,
      });
    }
    if (step.approverType === 'role' && !step.approverConfig.roleCode) {
      issues.push({
        level: 'warning',
        message: `Step "${step.name}" has no role configured.`,
      });
    }
  }

  const hasStart = definition.nodes.some((n) => n.type === 'start');
  const hasEnd = definition.nodes.some((n) => n.type === 'end');
  if (!hasStart || !hasEnd) {
    issues.push({
      level: 'error',
      message: 'Workflow graph must include start and end nodes.',
    });
  }

  return {
    valid: !issues.some((i) => i.level === 'error'),
    issues,
  };
}

export function describeMetadataPath(workflow: MetadataWorkflow): string {
  if (!workflow.steps.filter((s) => s.enabled).length) {
    return 'Submit → Complete';
  }
  return [
    'Submit',
    ...workflow.steps.filter((s) => s.enabled).map(approverSummary),
    'Complete',
  ].join(' → ');
}
