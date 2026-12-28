import { generateActiveSteps, stepMatchesRules } from './metadata/chain.js';
import { approverSummary } from './metadata/approver.js';
import { metadataToSimpleFlow } from './metadata/compile.js';
import type { MetadataWorkflowStep } from './metadata/types.js';
import type { WorkflowContext } from './engine-core/types.js';
import type { WorkflowDefinition } from './workflow-types.js';
import type { AssigneeResolver, ResolveContext } from './assignee.js';
import { resolveAssignees } from './assignee.js';

export interface ResolutionStep {
  stepId: string;
  name: string;
  included: boolean;
  reason?: string;
  approverSummary: string;
  predictedApprovers: string[];
}

export interface WorkflowResolutionSnapshot {
  workflowId: string;
  workflowName: string;
  pathLabel: string;
  steps: ResolutionStep[];
}

export async function buildResolutionSnapshot(opts: {
  workflowId: string;
  workflowName: string;
  definition: WorkflowDefinition;
  context: WorkflowContext;
  resolver: AssigneeResolver;
  submitterId: string;
  payload: Record<string, unknown>;
}): Promise<WorkflowResolutionSnapshot> {
  const metadata = opts.definition.metadataWorkflow;
  if (!metadata?.steps.length) {
    return {
      workflowId: opts.workflowId,
      workflowName: opts.workflowName,
      pathLabel: 'Submit → Complete',
      steps: [],
    };
  }

  const resolveCtx: ResolveContext = {
    submitterId: opts.submitterId,
    payload: opts.payload,
  };

  const steps: ResolutionStep[] = [];
  for (const step of metadata.steps) {
    if (!step.enabled) {
      steps.push({
        stepId: step.id,
        name: step.name,
        included: false,
        reason: 'Step disabled',
        approverSummary: approverSummary(step),
        predictedApprovers: [],
      });
      continue;
    }
    const included = stepMatchesRules(step, opts.context);
    let predictedApprovers: string[] = [];
    if (included) {
      const flow = metadataToSimpleFlow(
        { ...metadata, steps: [step] },
        opts.context,
        'runtime',
      );
      const assignee = flow.steps[0]?.assignee;
      if (assignee) {
        predictedApprovers = await resolveAssignees(
          opts.resolver,
          assignee,
          resolveCtx,
        );
      }
    }
    steps.push({
      stepId: step.id,
      name: step.name,
      included,
      reason: included ? undefined : 'Condition not met',
      approverSummary: approverSummary(step),
      predictedApprovers,
    });
  }

  const active = generateActiveSteps(metadata, opts.context);
  const pathLabel = [
    'Submit',
    ...active.map((s: MetadataWorkflowStep) => s.name || approverSummary(s)),
    'Complete',
  ].join(' → ');

  return {
    workflowId: opts.workflowId,
    workflowName: opts.workflowName,
    pathLabel,
    steps,
  };
}
