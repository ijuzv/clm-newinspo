import type { MetadataWorkflow } from './metadata/types.js';

export type WorkflowNodeType =
  | 'start'
  | 'end'
  | 'approval'
  | 'review'
  | 'conditional'
  | 'parallel_approval'
  | 'sequential_approval';

export type RoutingType =
  | 'static'
  | 'role'
  | 'department'
  | 'hierarchy'
  | 'group';

export type DepartmentSource = 'fixed' | 'submitter' | 'form_field';

export interface ApprovalNodeConfig {
  routingType?: RoutingType;
  approverIds?: string[];
  approverRole?: string;
  approverGroupId?: string;
  approverDepartmentId?: string;
  departmentSource?: DepartmentSource;
  hierarchyLevel?: number;
  slaHours?: number;
}

export interface WorkflowNode {
  id: string;
  type: WorkflowNodeType;
  label: string;
  x: number;
  y: number;
  width?: number;
  height?: number;
  config?: ApprovalNodeConfig | Record<string, unknown>;
}

export interface WorkflowEdge {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string;
  label?: string;
}

export interface WorkflowDefinition {
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
  canvasWidth?: number;
  canvasHeight?: number;
  metadataWorkflow?: MetadataWorkflow;
}

export const DEFAULT_WORKFLOW_DEFINITION: WorkflowDefinition = {
  nodes: [
    { id: 'start', type: 'start', label: 'Start', x: 40, y: 200 },
    { id: 'end', type: 'end', label: 'End', x: 800, y: 200 },
  ],
  edges: [],
  canvasWidth: 960,
  canvasHeight: 480,
};

export function parseWorkflowDefinition(input: unknown): WorkflowDefinition {
  if (!input || typeof input !== 'object') return DEFAULT_WORKFLOW_DEFINITION;
  const d = input as WorkflowDefinition;
  if (!Array.isArray(d.nodes) || !Array.isArray(d.edges)) {
    return DEFAULT_WORKFLOW_DEFINITION;
  }
  return d;
}

export function isWaitNode(type: WorkflowNodeType): boolean {
  return (
    type === 'approval' ||
    type === 'review' ||
    type === 'parallel_approval' ||
    type === 'sequential_approval'
  );
}
