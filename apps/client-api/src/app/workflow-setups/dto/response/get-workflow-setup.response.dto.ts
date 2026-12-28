import type {
  ApproverType,
  GroupApprovalResolution,
  OperatorType,
  ReferbackReinitiateFlow,
  SlaUnit,
  WorkflowSetupStatus,
} from '../request/save-workflow-setup.request.dto.js';

export class WorkflowConditionResponseDto {
  id!: string;
  formTemplateFieldId!: string;
  operatorType!: OperatorType | string;
  fieldValueText!: string | null;
  fieldDateValue!: string | null;
  fieldValueFrom!: number | null;
  fieldValueTo!: number | null;
  fieldDateFrom!: string | null;
  fieldDateTo!: string | null;
  formField!: {
    id: string;
    fieldKey: string | null;
    label: string | null;
  } | null;
}

export class WorkflowLevelOptionsResponseDto {
  slaEnabled!: boolean;
  slaDuration!: number | null;
  slaUnit!: SlaUnit | string | null;
  slaAutoApprove!: boolean;
  slaEscalateToManager!: boolean;
  approveCommentsRequired!: boolean;
  groupApprovalResolution!: GroupApprovalResolution | string;
  approveQuestionnairePopup!: boolean;
  approveQuestionnaireFormTemplateId!: string | null;
  approvalNotificationToRequester!: boolean;
  approvalNotificationToNextApprover!: boolean;
  esignEnabled!: boolean;
  witnessEsignRequired!: boolean;
  rejectCommentsRequired!: boolean;
  rejectQuestionnairePopup!: boolean;
  rejectQuestionnaireFormTemplateId!: string | null;
  referbackCommentsRequired!: boolean;
  referbackReinitiateFlow!: ReferbackReinitiateFlow | string | null;
}

export class WorkflowLevelResponseDto {
  id!: string;
  levelOrder!: number;
  roleId!: string | null;
  roleCode!: string | null;
  roleName!: string | null;
  approverType!: ApproverType | string;
  businessLogicEnabled!: boolean;
  conditionMatch!: 'all' | 'any' | string;
  delegationApproval!: boolean;
  delegationApproverId!: string | null;
  conditions!: WorkflowConditionResponseDto[];
  options!: WorkflowLevelOptionsResponseDto | null;
}

export class GetWorkflowSetupResponseDto {
  id!: string;
  name!: string;
  description!: string | null;
  status!: WorkflowSetupStatus | string;
  versionNumber!: number;
  formTemplateId!: string;
  formTypeId!: string | null;
  formTypeCode!: string | null;
  formTemplate!: { id: string; title: string } | null;
  levels!: WorkflowLevelResponseDto[];
  createdAt!: string;
  updatedAt!: string;
  createdBy!: string | null;
}
