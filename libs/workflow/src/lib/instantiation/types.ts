import type {
  BusinessConditionOperator,
  ConditionMatch,
  GroupApprovalResolution,
  ReferbackReinitiateFlow,
  SlaUnit,
  SubmissionApprovalStatus,
  WorkflowLevelApproverType,
} from '../constants/status.js';

export type FormFieldValue = {
  fieldId: string;
  fieldKey?: string | null;
  valueText?: string | null;
  valueNum?: number | null;
  valueBool?: boolean | null;
  valueDate?: Date | string | null;
};

export type BusinessConditionInput = {
  formTemplateFieldId: string;
  operatorType: BusinessConditionOperator | string;
  fieldValueText?: string | null;
  fieldDateValue?: Date | string | null;
  fieldValueFrom?: number | null;
  fieldValueTo?: number | null;
  fieldDateFrom?: Date | string | null;
  fieldDateTo?: Date | string | null;
  isActive?: boolean;
};

export type LevelOptionsInput = {
  slaEnabled?: boolean;
  slaDuration?: number | null;
  slaUnit?: SlaUnit | string | null;
  slaAutoApprove?: boolean;
  slaEscalateToManager?: boolean;
  groupApprovalResolution?: GroupApprovalResolution | string | null;
  approveCommentsRequired?: boolean;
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
  referbackReinitiateFlow?: ReferbackReinitiateFlow | string | null;
};

export type WorkflowLevelInput = {
  id: string;
  levelOrder: number;
  roleId?: string | null;
  approverType: WorkflowLevelApproverType | string;
  businessLogicEnabled?: boolean;
  /** all = AND (default), any = OR across this level's conditions. */
  conditionMatch?: ConditionMatch | string | null;
  delegationApproval?: boolean;
  delegationApproverId?: string | null;
  isActive?: boolean;
  conditions?: BusinessConditionInput[];
  options?: LevelOptionsInput | null;
};

export type ApprovalPlanRow = {
  workflowLevelId: string;
  /** Runtime step 1..N for this submission (after match/skip), not workflowLevels.levelOrder. */
  levelOrder: number;
  departmentId: string | null;
  roleId: string | null;
  /** Actor who later acts — left null at instantiate (except future manager resolve). */
  userId: string | null;
  /** Set when a delegate acts — null at instantiate (see workflowLevels.delegationApproval). */
  delegateUserId: string | null;
  /** True when level approverType is reporting_manager. */
  isReportingManager: boolean;
  approvalStatus: SubmissionApprovalStatus;
  isFinalApprover: boolean;
  slaExceedsAt: Date | null;
  // Snapshot of level options at instantiate time
  slaEnabled: boolean;
  slaDuration: number | null;
  slaUnit: string | null;
  slaAutoApproveEnabled: boolean;
  slaEsclateToManager: boolean;
  groupApprovalResolution: string | null;
  approveCommentsRequired: boolean;
  approveQuestionairePopup: boolean;
  approveQuestionnaireFormTemplateId: string | null;
  approvalNotificationToRequester: boolean;
  approvalNotificationToNextApprover: boolean;
  esignEnabled: boolean;
  witnessEsignEnabled: boolean;
  rejectCommentsRequired: boolean;
  rejectQuestionnairePopup: boolean;
  rejectQuestionnaireFormTemplateId: string | null;
  referbackCommentsRequired: boolean;
  referbackReinitiateFlow: string | null;
};

import type { RequestorManagerIds } from './reporting-manager-skip.js';

export type BuildApprovalPlanInput = {
  levels: WorkflowLevelInput[];
  fieldValues: FormFieldValue[];
  departmentId?: string | null;
  now?: Date;
  /** When set, RM levels are omitted if requestor has no managers (see reporting-manager-skip). */
  requestorManagers?: RequestorManagerIds | null;
};
