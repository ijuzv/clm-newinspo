import type { WorkflowContext } from '../engine-core/types.js';
import {
  compileSimpleFlow,
  parseSimpleFlow,
  type ApprovalFlowStep,
  type SimpleFlow,
} from '../workflow-step-builder.js';
import type { WorkflowDefinition } from '../workflow-types.js';
import {
  approvalFlowStepToMetadataStep,
  approverConfigToAssignee,
} from './approver.js';
import { generateActiveSteps, generateConfiguredSteps } from './chain.js';
import {
  defaultMetadataWorkflow,
  normalizeMetadataWorkflow,
  type MetadataWorkflow,
} from './types.js';

export type MetadataCompileMode = 'configured' | 'runtime';

export function simpleFlowToMetadataWorkflow(
  flow: SimpleFlow,
): MetadataWorkflow {
  const steps = flow.steps.filter(
    (s): s is ApprovalFlowStep => s.kind === 'approval',
  );
  return {
    version: 1,
    duplicatePolicy: 'keep_first',
    steps: steps.map((s, i) => approvalFlowStepToMetadataStep(s, i + 1)),
  };
}

export function metadataToSimpleFlow(
  workflow: MetadataWorkflow,
  context: WorkflowContext = {},
  mode: MetadataCompileMode = 'runtime',
): SimpleFlow {
  const active =
    mode === 'configured'
      ? generateConfiguredSteps(workflow)
      : generateActiveSteps(workflow, context);

  return {
    steps: active.map((step) => ({
      kind: 'approval' as const,
      id: step.id,
      label: step.name,
      assignee: approverConfigToAssignee(step, context),
      slaHours: step.slaHours ?? 48,
    })),
  };
}

export function compileMetadataWorkflowDefinition(
  workflow: MetadataWorkflow,
  context: WorkflowContext = {},
  mode: MetadataCompileMode = 'runtime',
): WorkflowDefinition {
  const flow = metadataToSimpleFlow(workflow, context, mode);
  return { ...compileSimpleFlow(flow), metadataWorkflow: workflow };
}

export function parseMetadataWorkflow(
  definition: WorkflowDefinition,
): MetadataWorkflow {
  const embedded = normalizeMetadataWorkflow(definition.metadataWorkflow);
  if (embedded?.steps.length) return embedded;
  const fromGraph = simpleFlowToMetadataWorkflow(parseSimpleFlow(definition));
  return fromGraph.steps.length ? fromGraph : defaultMetadataWorkflow();
}

export function buildPersistedDefinition(
  metadata: MetadataWorkflow,
  mode: MetadataCompileMode = 'configured',
): WorkflowDefinition {
  return compileMetadataWorkflowDefinition(metadata, {}, mode);
}

export function buildPreviewContext(
  samplePayload: Record<string, unknown> = {},
): WorkflowContext {
  const ctx: WorkflowContext = { ...samplePayload };
  for (const [key, value] of Object.entries(samplePayload)) {
    ctx[`form.${key}`] = value;
    if (typeof value === 'object' && value !== null && 'amount' in value) {
      ctx[`form.${key}`] = (value as { amount: unknown }).amount;
    }
  }
  return ctx;
}

export function compileMetadataForPreview(
  workflow: MetadataWorkflow,
  samplePayload?: Record<string, unknown>,
): WorkflowDefinition {
  const ctx = buildPreviewContext(samplePayload ?? {});
  return compileMetadataWorkflowDefinition(workflow, ctx, 'runtime');
}
