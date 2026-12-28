import { clientFetch } from './query.js';

import type { WorkflowSetupStatus } from '@clm/workflow';

export type { WorkflowSetupStatus };

export type ApproverType =
  | 'role_based'
  | 'department_based'
  | 'reporting_manager';

export type FormListItem = {
  id: string;
  title: string;
  status: string;
  workflowId: string | null;
};

export type WorkflowDirectory = {
  users: { id: string; name: string; email: string }[];
  roles: { id?: string; code: string; label: string }[];
  groups: { code: string; label: string }[];
  departments: { id: string; name: string }[];
};

export type OperatorType =
  | 'equals'
  | 'not_equals'
  | 'less_than'
  | 'less_than_equals'
  | 'greater_than'
  | 'greater_than_equals'
  | 'contains'
  | 'not_contains'
  | 'exists'
  | 'missing';

export type WorkflowConditionDto = {
  formTemplateFieldId: string;
  operatorType: OperatorType;
  fieldValueText?: string | null;
  fieldDateValue?: string | null;
  fieldValueFrom?: number | null;
  fieldValueTo?: number | null;
  fieldDateFrom?: string | null;
  fieldDateTo?: string | null;
};

export type WorkflowLevelOptionsDto = {
  slaEnabled?: boolean;
  slaDuration?: number | null;
  slaUnit?: 'hours' | 'days' | 'weeks' | null;
  slaAutoApprove?: boolean;
  slaEscalateToManager?: boolean;
  approveCommentsRequired?: boolean;
  groupApprovalResolution?: 'anyone' | 'everyone' | 'majority';
  approveQuestionnairePopup?: boolean;
  approveQuestionnaireFormTemplateId?: string | null;
  approvalNotificationToRequester?: boolean;
  approvalNotificationToNextApprover?: boolean;
  esignEnabled?: boolean;
  witnessEsignRequired?: boolean;
  rejectCommentsRequired?: boolean;
  rejectQuestionnairePopup?: boolean;
  rejectQuestionnaireFormTemplateId?: string | null;
  referbackCommentsRequired?: boolean;
  referbackReinitiateFlow?: 'resume' | 'restart' | null;
};

export type WorkflowLevelDto = {
  name?: string;
  levelOrder: number;
  roleId?: string | null;
  roleCode?: string | null;
  approverType: ApproverType;
  businessLogicEnabled?: boolean;
  /** all = AND (default), any = OR — evaluated at form submit. */
  conditionMatch?: 'all' | 'any';
  delegationApproval?: boolean;
  delegationApproverId?: string | null;
  conditions?: WorkflowConditionDto[];
  options?: WorkflowLevelOptionsDto;
};

export type SaveWorkflowSetupBody = {
  id?: string;
  name: string;
  formTemplateId: string;
  formTypeId?: string | null;
  description?: string | null;
  status: WorkflowSetupStatus;
  levels: WorkflowLevelDto[];
};

export type WorkflowSetupListItem = {
  id: string;
  name: string;
  description: string | null;
  status: string;
  versionNumber: number;
  formTemplateId: string;
  formTemplate: { id: string; title: string } | null;
  /** Form type code (e.g. contract, rfp). */
  formTypeCode?: string | null;
  /** Form type display name. */
  formTypeName?: string | null;
  /** True when linked form is published + isActive. */
  formIsActive?: boolean;
  /** Linked form last updated (proxy for mapped date). */
  formMappedAt?: string | null;
  levelCount: number;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  createdByName?: string | null;
};

export type WorkflowConditionResponse = WorkflowConditionDto & {
  id: string;
  formField: {
    id: string;
    fieldKey: string | null;
    label: string | null;
  } | null;
};

export type WorkflowLevelResponse = {
  id: string;
  levelOrder: number;
  roleId: string | null;
  roleCode: string | null;
  roleName: string | null;
  approverType: ApproverType | string;
  businessLogicEnabled: boolean;
  conditionMatch?: 'all' | 'any' | string;
  delegationApproval: boolean;
  delegationApproverId: string | null;
  conditions: WorkflowConditionResponse[];
  options: WorkflowLevelOptionsDto | null;
};

export type GetWorkflowSetupResult = {
  id: string;
  name: string;
  description: string | null;
  status: string;
  versionNumber: number;
  formTemplateId: string;
  formTypeId?: string | null;
  formTypeCode?: string | null;
  formTemplate: { id: string; title: string } | null;
  levels: WorkflowLevelResponse[];
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
};

export type SaveWorkflowSetupResult = {
  id: string;
  name: string;
  status: WorkflowSetupStatus;
  versionNumber: number;
  formTemplateId: string;
  message: string;
};

export type ListWorkflowSetupsParams = {
  status?: 'draft' | 'published' | 'inactive';
  page?: number;
  limit?: number;
};

export type ListWorkflowSetupsResult = {
  data: WorkflowSetupListItem[];
  total: number;
  page: number;
  limit: number;
};

function toListQuery(params: ListWorkflowSetupsParams): string {
  const qs = new URLSearchParams();
  if (params.status) qs.set('status', params.status);
  if (params.page != null) qs.set('page', String(params.page));
  if (params.limit != null) qs.set('limit', String(params.limit));
  const s = qs.toString();
  return s ? `?${s}` : '';
}

export const workflowSetupsApi = {
  list: (params: ListWorkflowSetupsParams = {}) =>
    clientFetch<ListWorkflowSetupsResult>(
      `/workflow-setups${toListQuery(params)}`,
    ),

  get: (id: string) =>
    clientFetch<GetWorkflowSetupResult>(`/workflow-setups/${id}`),

  create: (body: SaveWorkflowSetupBody) =>
    clientFetch<SaveWorkflowSetupResult>('/workflow-setups', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  update: (id: string, body: SaveWorkflowSetupBody) =>
    clientFetch<SaveWorkflowSetupResult>(`/workflow-setups/${id}`, {
      method: 'PUT',
      body: JSON.stringify(body),
    }),

  /** Retire published setup and create a new versioned row. */
  publishNewVersion: (id: string, body: SaveWorkflowSetupBody) =>
    clientFetch<SaveWorkflowSetupResult>(`/workflow-setups/${id}/versions`, {
      method: 'POST',
      body: JSON.stringify({ ...body, status: 'published' }),
    }),

  remove: (id: string) =>
    clientFetch<{ ok: boolean; id: string; message: string }>(
      `/workflow-setups/${id}`,
      { method: 'DELETE' },
    ),
};
