import type {
  WorkflowDefinition,
  WorkflowEdge,
  WorkflowNode,
} from './workflow-types.js';

export type AssigneeType =
  | 'manager'
  | 'department_role'
  | 'role'
  | 'group'
  | 'user'
  | 'form_field';

export interface AssigneeConfig {
  type: AssigneeType;
  hierarchyLevel?: number;
  departmentId?: string;
  departmentSource?: 'fixed' | 'submitter' | 'form_field';
  roleCode?: string;
  groupCode?: string;
  userId?: string;
  fieldId?: string;
}

export interface ApprovalFlowStep {
  kind: 'approval';
  id: string;
  label: string;
  assignee: AssigneeConfig;
  slaHours?: number;
}

export type SimpleFlowStep = ApprovalFlowStep;

export interface SimpleFlow {
  steps: SimpleFlowStep[];
}

function createGraphStepId(): string {
  return `step_${Math.random().toString(36).slice(2, 10)}`;
}

export function defaultApprovalStep(
  partial?: Partial<ApprovalFlowStep>,
): ApprovalFlowStep {
  return {
    kind: 'approval',
    id: createGraphStepId(),
    label: 'Approval',
    assignee: { type: 'manager', hierarchyLevel: 1 },
    slaHours: 48,
    ...partial,
  };
}

function edgeId(): string {
  return `e_${Math.random().toString(36).slice(2, 10)}`;
}

function assigneeToNodeConfig(
  assignee: AssigneeConfig,
  slaHours?: number,
): Record<string, unknown> {
  const base = { slaHours: slaHours ?? 48 };
  switch (assignee.type) {
    case 'manager':
      return {
        ...base,
        routingType: 'hierarchy',
        hierarchyLevel: assignee.hierarchyLevel ?? 1,
      };
    case 'user':
      return {
        ...base,
        routingType: 'static',
        approverIds: assignee.userId ? [assignee.userId] : [],
      };
    case 'role':
      return { ...base, routingType: 'role', approverRole: assignee.roleCode };
    case 'group':
      return {
        ...base,
        routingType: 'group',
        approverGroupId: assignee.groupCode,
      };
    case 'department_role':
      return {
        ...base,
        routingType: 'department',
        approverRole: assignee.roleCode,
        departmentSource: assignee.departmentSource ?? 'fixed',
      };
    default:
      return base;
  }
}

function layoutNode(
  id: string,
  type: WorkflowNode['type'],
  label: string,
  x: number,
  y: number,
  config?: Record<string, unknown>,
): WorkflowNode {
  return { id, type, label, x, y, config };
}

export function compileSimpleFlow(flow: SimpleFlow): WorkflowDefinition {
  const nodes: WorkflowNode[] = [
    layoutNode('start', 'start', 'Start', 40, 200),
    layoutNode('end', 'end', 'End', 1200, 200),
  ];
  const edges: WorkflowEdge[] = [];
  let prev = 'start';
  let x = 240;

  for (const step of flow.steps) {
    if (step.kind !== 'approval') continue;
    const config = assigneeToNodeConfig(step.assignee, step.slaHours);
    nodes.push(layoutNode(step.id, 'approval', step.label, x, 200, config));
    edges.push({ id: edgeId(), source: prev, target: step.id });
    prev = step.id;
    x += 260;
  }

  edges.push({ id: edgeId(), source: prev, target: 'end' });

  return {
    nodes,
    edges,
    canvasWidth: Math.max(x + 280, 960),
    canvasHeight: 480,
  };
}

export function parseSimpleFlow(definition: WorkflowDefinition): SimpleFlow {
  const start = definition.nodes.find((n) => n.type === 'start');
  if (!start) return { steps: [] };

  const steps: ApprovalFlowStep[] = [];
  let currentId = definition.edges.find((e) => e.source === start.id)?.target;

  while (currentId && currentId !== 'end') {
    const node = definition.nodes.find((n) => n.id === currentId);
    if (!node || node.type !== 'approval') break;
    const config = (node.config ?? {}) as Record<string, unknown>;
    steps.push({
      kind: 'approval',
      id: node.id,
      label: node.label,
      assignee: configToAssignee(config),
      slaHours: config.slaHours as number | undefined,
    });
    currentId = definition.edges.find((e) => e.source === currentId)?.target;
  }

  return { steps };
}

function configToAssignee(config: Record<string, unknown>): AssigneeConfig {
  const routing = config.routingType as string | undefined;
  if (routing === 'hierarchy') {
    return {
      type: 'manager',
      hierarchyLevel: (config.hierarchyLevel as number) ?? 1,
    };
  }
  if (routing === 'role') {
    return { type: 'role', roleCode: config.approverRole as string };
  }
  if (routing === 'group') {
    return { type: 'group', groupCode: config.approverGroupId as string };
  }
  if (routing === 'static') {
    const ids = config.approverIds as string[] | undefined;
    return { type: 'user', userId: ids?.[0] };
  }
  return { type: 'manager', hierarchyLevel: 1 };
}
