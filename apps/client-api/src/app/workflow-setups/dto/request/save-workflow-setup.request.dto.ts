import type {
  BusinessConditionOperator,
  GroupApprovalResolution,
  ReferbackReinitiateFlow,
  SlaUnit,
  WorkflowLevelApproverType,
  WorkflowSetupStatus,
} from '@clm/workflow';

export type {
  GroupApprovalResolution,
  ReferbackReinitiateFlow,
  SlaUnit,
  WorkflowSetupStatus,
};

export type ApproverType = WorkflowLevelApproverType;
export type OperatorType = BusinessConditionOperator;

export interface WorkflowConditionDto {
  formTemplateFieldId: string;
  operatorType: OperatorType;
  fieldValueText?: string | null;
  fieldDateValue?: string | null;
  fieldValueFrom?: number | null;
  fieldValueTo?: number | null;
  fieldDateFrom?: string | null;
  fieldDateTo?: string | null;
}

export interface WorkflowLevelOptionsDto {
  slaEnabled?: boolean;
  slaDuration?: number | null;
  slaUnit?: SlaUnit | null;
  slaAutoApprove?: boolean;
  slaEscalateToManager?: boolean;
  approveCommentsRequired?: boolean;
  groupApprovalResolution?: GroupApprovalResolution;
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
  referbackReinitiateFlow?: ReferbackReinitiateFlow | null;
}

export interface WorkflowLevelDto {
  /** Optional designer label; not persisted on workflowLevels. */
  name?: string;
  levelOrder: number;
  roleId?: string | null;
  roleCode?: string | null;
  approverType: ApproverType;
  businessLogicEnabled?: boolean;
  /** all = AND (default), any = OR across conditions at submit. */
  conditionMatch?: 'all' | 'any';
  delegationApproval?: boolean;
  delegationApproverId?: string | null;
  conditions?: WorkflowConditionDto[];
  options?: WorkflowLevelOptionsDto;
}

export class SaveWorkflowSetupRequestDto {
  id?: string;
  name!: string;
  formTemplateId!: string;
  /** Optional; when omitted, taken from the linked form template. */
  formTypeId?: string | null;
  description?: string | null;
  status!: WorkflowSetupStatus;
  levels!: WorkflowLevelDto[];
}
