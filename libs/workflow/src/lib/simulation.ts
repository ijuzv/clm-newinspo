import {
  compileMetadataWorkflowDefinition,
  buildPreviewContext,
} from './metadata/compile.js';
import { generateActiveSteps } from './metadata/chain.js';
import { approverSummary } from './metadata/approver.js';
import type { MetadataWorkflow } from './metadata/types.js';
import type { WorkflowDefinition } from './workflow-types.js';

export interface SimulatedPathStep {
  stepId: string;
  name: string;
  label: string;
}

export function simulateMetadataWorkflow(
  workflow: MetadataWorkflow,
  samplePayload: Record<string, unknown> = {},
): { steps: SimulatedPathStep[]; pathLabel: string } {
  const ctx = buildPreviewContext(samplePayload);
  const active = generateActiveSteps(workflow, ctx);
  const steps = active.map((s) => ({
    stepId: s.id,
    name: s.name,
    label: approverSummary(s),
  }));
  const pathLabel = [
    'Submit',
    ...steps.map((s) => s.name || s.label),
    'Complete',
  ].join(' → ');
  return { steps, pathLabel };
}

export function simulateWorkflowPath(
  definition: WorkflowDefinition,
  samplePayload: Record<string, unknown> = {},
): {
  steps: SimulatedPathStep[];
  pathLabel: string;
  definition: WorkflowDefinition;
} {
  const metadata = definition.metadataWorkflow;
  if (metadata?.steps.length) {
    const simulated = simulateMetadataWorkflow(metadata, samplePayload);
    const compiled = compileMetadataWorkflowDefinition(
      metadata,
      buildPreviewContext(samplePayload),
      'runtime',
    );
    return { ...simulated, definition: compiled };
  }
  const approvalNodes = definition.nodes.filter((n) => n.type === 'approval');
  const steps = approvalNodes.map((n) => ({
    stepId: n.id,
    name: n.label,
    label: n.label,
  }));
  return {
    steps,
    pathLabel: ['Submit', ...steps.map((s) => s.name), 'Complete'].join(' → '),
    definition,
  };
}
