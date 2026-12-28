import {
  resolveAssignees,
  type AssigneeResolver,
  type ResolveContext,
} from './assignee.js';
import {
  buildPreviewContext,
  compileMetadataWorkflowDefinition,
} from './metadata/compile.js';
import { buildResolutionSnapshot } from './resolution.js';
import type { WorkflowContext } from './engine-core/types.js';
import {
  isWaitNode,
  parseWorkflowDefinition,
  type WorkflowDefinition,
} from './workflow-types.js';
import { parseSimpleFlow } from './workflow-step-builder.js';

export interface WorkflowRunRow {
  id: string;
  workflowId: string;
  submissionId: string;
  status: string;
  currentNodeId: string | null;
  context: Record<string, unknown>;
  definitionSnapshot: WorkflowDefinition;
}

export interface WorkflowTaskRow {
  id: string;
  runId: string;
  nodeId: string;
  assigneeId: string;
  status: string;
  sequenceOrder: number;
}

export interface WorkflowStore {
  insertRun(workflowId: string, submissionId: string): Promise<string>;
  updateRun(
    runId: string,
    patch: Partial<{
      status: string;
      currentNodeId: string | null;
      context: Record<string, unknown>;
      definitionSnapshot: WorkflowDefinition;
    }>,
  ): Promise<void>;
  getRunBySubmission(submissionId: string): Promise<WorkflowRunRow | null>;
  insertTask(task: {
    runId: string;
    nodeId: string;
    assigneeId: string;
    sequenceOrder: number;
    dueAt?: Date | null;
  }): Promise<string>;
  updateTasks(
    filter: { runId: string; assigneeId: string; status: string },
    patch: { status: string; decidedAt: Date; comment?: string | null },
  ): Promise<void>;
  updateSubmission(
    submissionId: string,
    patch: Partial<{
      status: string;
      currentApproverId: string | null;
      workflowRunId: string;
    }>,
  ): Promise<void>;
  insertAction(action: {
    submissionId: string;
    actorId: string;
    action: string;
    comment?: string | null;
  }): Promise<void>;
}

function outgoing(def: WorkflowDefinition, nodeId: string): string | undefined {
  return def.edges.find((e) => e.source === nodeId)?.target;
}

function slaDue(hours?: number): Date | null {
  if (!hours || hours <= 0) return null;
  return new Date(Date.now() + hours * 3_600_000);
}

async function resolveNodeApprovers(
  resolver: AssigneeResolver,
  nodeId: string,
  definition: WorkflowDefinition,
  ctx: ResolveContext,
): Promise<string[]> {
  const node = definition.nodes.find((n) => n.id === nodeId);
  if (!node || !isWaitNode(node.type)) return [];
  const flow = parseSimpleFlow(definition);
  const step = flow.steps.find((s) => s.id === nodeId);
  if (!step) return [];
  return resolveAssignees(resolver, step.assignee, ctx);
}

export async function startWorkflowRun(
  store: WorkflowStore,
  resolver: AssigneeResolver,
  opts: {
    workflowId: string;
    workflowName: string;
    submissionId: string;
    submitterId: string;
    definition: WorkflowDefinition;
    payload: Record<string, unknown>;
  },
): Promise<{ runId: string; completed: boolean }> {
  const normalized = parseWorkflowDefinition(opts.definition);
  const runId = await store.insertRun(opts.workflowId, opts.submissionId);
  await store.updateSubmission(opts.submissionId, { workflowRunId: runId });

  const context: WorkflowContext = buildPreviewContext(opts.payload);
  let definition = normalized;

  if (normalized.metadataWorkflow?.steps.length) {
    const snapshot = await buildResolutionSnapshot({
      workflowId: opts.workflowId,
      workflowName: opts.workflowName,
      definition: normalized,
      context,
      resolver,
      submitterId: opts.submitterId,
      payload: opts.payload,
    });
    definition = compileMetadataWorkflowDefinition(
      normalized.metadataWorkflow,
      context,
      'runtime',
    );
    definition.metadataWorkflow = normalized.metadataWorkflow;
    await store.updateRun(runId, {
      definitionSnapshot: normalized,
      context: { resolutionSnapshot: snapshot },
    });
  } else {
    await store.updateRun(runId, {
      definitionSnapshot: normalized,
      context: {},
    });
  }

  const completed = await advanceFromNode(store, resolver, {
    runId,
    submissionId: opts.submissionId,
    submitterId: opts.submitterId,
    definition,
    nodeId: 'start',
    payload: opts.payload,
  });

  return { runId, completed };
}

async function advanceFromNode(
  store: WorkflowStore,
  resolver: AssigneeResolver,
  opts: {
    runId: string;
    submissionId: string;
    submitterId: string;
    definition: WorkflowDefinition;
    nodeId: string;
    payload: Record<string, unknown>;
  },
): Promise<boolean> {
  let nodeId = opts.nodeId;
  const resolveCtx: ResolveContext = {
    submitterId: opts.submitterId,
    payload: opts.payload,
  };

  while (nodeId) {
    const node = opts.definition.nodes.find((n) => n.id === nodeId);
    if (!node) break;

    if (node.type === 'end') {
      await store.updateRun(opts.runId, {
        status: 'completed',
        currentNodeId: 'end',
      });
      await store.updateSubmission(opts.submissionId, {
        status: 'approved',
        currentApproverId: null,
      });
      return true;
    }

    if (!isWaitNode(node.type)) {
      nodeId = outgoing(opts.definition, nodeId) ?? '';
      continue;
    }

    const approvers = await resolveNodeApprovers(
      resolver,
      nodeId,
      opts.definition,
      resolveCtx,
    );

    // ponytail: empty approver list auto-skips; upgrade to block run when UM wired
    if (!approvers.length) {
      nodeId = outgoing(opts.definition, nodeId) ?? '';
      continue;
    }

    const assigneeId = approvers[0]!;
    const config = (node.config ?? {}) as { slaHours?: number };
    await store.insertTask({
      runId: opts.runId,
      nodeId,
      assigneeId,
      sequenceOrder: 0,
      dueAt: slaDue(config.slaHours),
    });
    await store.updateRun(opts.runId, { currentNodeId: nodeId });
    await store.updateSubmission(opts.submissionId, {
      status: 'pending',
      currentApproverId: assigneeId,
    });
    return false;
  }

  return false;
}

export async function advanceWorkflowOnDecision(
  store: WorkflowStore,
  resolver: AssigneeResolver,
  opts: {
    submissionId: string;
    submitterId: string;
    actorId: string;
    action: 'approved' | 'rejected';
    comment?: string;
    payload: Record<string, unknown>;
  },
): Promise<void> {
  const run = await store.getRunBySubmission(opts.submissionId);
  if (!run || run.status !== 'running') return;

  const definition = parseWorkflowDefinition(run.definitionSnapshot);
  const nodeId = run.currentNodeId;
  if (!nodeId) return;

  await store.updateTasks(
    { runId: run.id, assigneeId: opts.actorId, status: 'pending' },
    {
      status: opts.action,
      decidedAt: new Date(),
      comment: opts.comment ?? null,
    },
  );

  await store.insertAction({
    submissionId: opts.submissionId,
    actorId: opts.actorId,
    action: opts.action,
    comment: opts.comment,
  });

  if (opts.action === 'rejected') {
    const metadata = definition.metadataWorkflow;
    const step = metadata?.steps.find((s) => s.id === nodeId);
    if (!step || step.stopOnReject !== false) {
      await store.updateRun(run.id, {
        status: 'rejected',
        currentNodeId: null,
      });
      await store.updateSubmission(opts.submissionId, {
        status: 'rejected',
        currentApproverId: null,
      });
      return;
    }
  }

  const nextId = outgoing(definition, nodeId);
  if (!nextId) {
    await store.updateRun(run.id, {
      status: 'completed',
      currentNodeId: 'end',
    });
    await store.updateSubmission(opts.submissionId, {
      status: 'approved',
      currentApproverId: null,
    });
    return;
  }

  await advanceFromNode(store, resolver, {
    runId: run.id,
    submissionId: opts.submissionId,
    submitterId: opts.submitterId,
    definition,
    nodeId: nextId,
    payload: opts.payload,
  });
}
