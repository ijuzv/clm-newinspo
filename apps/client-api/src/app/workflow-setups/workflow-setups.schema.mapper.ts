import {
  BUSINESS_CONDITION_OPERATOR,
  GROUP_APPROVAL_RESOLUTION,
  REFERBACK_REINITIATE_FLOW,
  SLA_UNIT,
  WORKFLOW_LEVEL_APPROVER_TYPE,
} from '@clm/workflow';
import type {
  WorkflowConditionDto,
  WorkflowLevelDto,
  WorkflowLevelOptionsDto,
} from './dto/index.js';
import {
  GetWorkflowSetupResponseDto,
  ListWorkflowSetupItemResponseDto,
  SaveWorkflowSetupResponseDto,
  WorkflowConditionResponseDto,
  WorkflowLevelOptionsResponseDto,
  WorkflowLevelResponseDto,
} from './dto/index.js';

const OPERATOR_TYPES = new Set<string>(
  Object.values(BUSINESS_CONDITION_OPERATOR),
);

const APPROVER_TYPES = new Set<string>(
  Object.values(WORKFLOW_LEVEL_APPROVER_TYPE),
);

const SLA_UNITS = new Set<string>(Object.values(SLA_UNIT));

const GROUP_RESOLUTIONS = new Set<string>(
  Object.values(GROUP_APPROVAL_RESOLUTION),
);

const REFERBACK_FLOWS = new Set<string>(
  Object.values(REFERBACK_REINITIATE_FLOW),
);

export function toDateOrNull(value?: string | null): Date | null {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function toIsoDate(value: Date | null | undefined): string | null {
  if (!value) return null;
  return value.toISOString().slice(0, 10);
}

export function defaultLevelOptions(): Required<
  Omit<
    WorkflowLevelOptionsDto,
    | 'slaDuration'
    | 'slaUnit'
    | 'approveQuestionnaireFormTemplateId'
    | 'rejectQuestionnaireFormTemplateId'
    | 'referbackReinitiateFlow'
  >
> &
  Pick<
    WorkflowLevelOptionsDto,
    | 'slaDuration'
    | 'slaUnit'
    | 'approveQuestionnaireFormTemplateId'
    | 'rejectQuestionnaireFormTemplateId'
    | 'referbackReinitiateFlow'
  > {
  return {
    slaEnabled: false,
    slaDuration: null,
    slaUnit: null,
    slaAutoApprove: false,
    slaEscalateToManager: false,
    approveCommentsRequired: false,
    groupApprovalResolution: 'anyone',
    approveQuestionnairePopup: false,
    approveQuestionnaireFormTemplateId: null,
    approvalNotificationToRequester: true,
    approvalNotificationToNextApprover: true,
    esignEnabled: true,
    witnessEsignRequired: true,
    rejectCommentsRequired: false,
    rejectQuestionnairePopup: false,
    rejectQuestionnaireFormTemplateId: null,
    referbackCommentsRequired: false,
    referbackReinitiateFlow: null,
  };
}

export function mapOptionsToPrisma(options?: WorkflowLevelOptionsDto | null) {
  const base = { ...defaultLevelOptions(), ...options };
  const slaUnit =
    base.slaUnit && SLA_UNITS.has(base.slaUnit) ? base.slaUnit : null;
  const groupApprovalResolution = GROUP_RESOLUTIONS.has(
    base.groupApprovalResolution ?? '',
  )
    ? base.groupApprovalResolution!
    : 'anyone';
  const referbackReinitiateFlow =
    base.referbackReinitiateFlow &&
    REFERBACK_FLOWS.has(base.referbackReinitiateFlow)
      ? base.referbackReinitiateFlow
      : null;

  return {
    slaEnabled: !!base.slaEnabled,
    slaDuration: base.slaDuration ?? null,
    slaUnit,
    slaAutoApprove: !!base.slaAutoApprove,
    slaEscalateToManager: !!base.slaEscalateToManager,
    approveCommentsRequired: !!base.approveCommentsRequired,
    groupApprovalResolution,
    approveQuestionnairePopup: !!base.approveQuestionnairePopup,
    approveQuestionnaireFormTemplateId:
      base.approveQuestionnaireFormTemplateId ?? null,
    approvalNotificationToRequester:
      base.approvalNotificationToRequester ?? true,
    approvalNotificationToNextApprover:
      base.approvalNotificationToNextApprover ?? true,
    esignEnabled: base.esignEnabled ?? true,
    witnessEsignRequired: base.witnessEsignRequired ?? true,
    rejectCommentsRequired: !!base.rejectCommentsRequired,
    rejectQuestionnairePopup: !!base.rejectQuestionnairePopup,
    rejectQuestionnaireFormTemplateId:
      base.rejectQuestionnaireFormTemplateId ?? null,
    referbackCommentsRequired: !!base.referbackCommentsRequired,
    referbackReinitiateFlow,
  };
}

export function assertValidApproverType(value: string): boolean {
  return APPROVER_TYPES.has(value);
}

export function assertValidOperatorType(value: string): boolean {
  return OPERATOR_TYPES.has(value);
}

export function mapListItem(row: {
  id: string;
  name: string;
  description: string | null;
  status: string;
  isActive: boolean;
  versionNumber: number;
  formTemplateId: string;
  createdAt: Date;
  updatedAt: Date;
  createdBy: string | null;
  formTemplates: {
    id: string;
    title: string;
    isActive: boolean;
    status: string;
    updatedAt: Date;
    formType?: { code: string; name: string } | null;
  } | null;
  formTypes?: { code: string; name: string } | null;
  userProfiles_workflowSetups_createdByTouserProfiles: {
    firstName: string;
    lastName: string;
  } | null;
  _count: { workflowLevels: number };
}): ListWorkflowSetupItemResponseDto {
  const item = new ListWorkflowSetupItemResponseDto();
  item.id = row.id;
  item.name = row.name;
  item.description = row.description;
  item.status = row.isActive ? row.status : 'inactive';
  item.versionNumber = row.versionNumber;
  item.formTemplateId = row.formTemplateId;
  item.formTemplate = row.formTemplates
    ? { id: row.formTemplates.id, title: row.formTemplates.title }
    : null;
  // Prefer setup.formTypeId; fall back to linked template type (legacy null formTypeId).
  const formType = row.formTypes ?? row.formTemplates?.formType ?? null;
  item.formTypeCode = formType?.code ?? null;
  item.formTypeName = formType?.name ?? null;
  item.formIsActive = Boolean(
    row.formTemplates?.isActive && row.formTemplates.status === 'published',
  );
  item.formMappedAt = row.formTemplates
    ? row.formTemplates.updatedAt.toISOString()
    : null;
  item.levelCount = row._count.workflowLevels;
  item.createdAt = row.createdAt.toISOString();
  item.updatedAt = row.updatedAt.toISOString();
  item.createdBy = row.createdBy;
  const profile = row.userProfiles_workflowSetups_createdByTouserProfiles;
  item.createdByName = profile
    ? `${profile.firstName} ${profile.lastName}`.trim() || null
    : null;
  return item;
}

function mapCondition(row: {
  id: string;
  formTemplateFieldId: string;
  operatorType: string;
  fieldValueText: string | null;
  fieldDateValue: Date | null;
  fieldValueFrom: number | null;
  fieldValueTo: number | null;
  fieldDateFrom: Date | null;
  fieldDateTo: Date | null;
  formFields: {
    id: string;
    fieldKey: string | null;
    label: string | null;
  } | null;
}): WorkflowConditionResponseDto {
  const dto = new WorkflowConditionResponseDto();
  dto.id = row.id;
  dto.formTemplateFieldId = row.formTemplateFieldId;
  dto.operatorType = row.operatorType;
  dto.fieldValueText = row.fieldValueText;
  dto.fieldDateValue = toIsoDate(row.fieldDateValue);
  dto.fieldValueFrom = row.fieldValueFrom;
  dto.fieldValueTo = row.fieldValueTo;
  dto.fieldDateFrom = toIsoDate(row.fieldDateFrom);
  dto.fieldDateTo = toIsoDate(row.fieldDateTo);
  dto.formField = row.formFields
    ? {
        id: row.formFields.id,
        fieldKey: row.formFields.fieldKey,
        label: row.formFields.label,
      }
    : null;
  return dto;
}

function mapOptions(row: {
  slaEnabled: boolean;
  slaDuration: number | null;
  slaUnit: string | null;
  slaAutoApprove: boolean;
  slaEscalateToManager: boolean;
  approveCommentsRequired: boolean;
  groupApprovalResolution: string;
  approveQuestionnairePopup: boolean;
  approveQuestionnaireFormTemplateId: string | null;
  approvalNotificationToRequester: boolean;
  approvalNotificationToNextApprover: boolean;
  esignEnabled: boolean;
  witnessEsignRequired: boolean;
  rejectCommentsRequired: boolean;
  rejectQuestionnairePopup: boolean;
  rejectQuestionnaireFormTemplateId: string | null;
  referbackCommentsRequired: boolean;
  referbackReinitiateFlow: string | null;
}): WorkflowLevelOptionsResponseDto {
  const dto = new WorkflowLevelOptionsResponseDto();
  dto.slaEnabled = row.slaEnabled;
  dto.slaDuration = row.slaDuration;
  dto.slaUnit = row.slaUnit;
  dto.slaAutoApprove = row.slaAutoApprove;
  dto.slaEscalateToManager = row.slaEscalateToManager;
  dto.approveCommentsRequired = row.approveCommentsRequired;
  dto.groupApprovalResolution = row.groupApprovalResolution;
  dto.approveQuestionnairePopup = row.approveQuestionnairePopup;
  dto.approveQuestionnaireFormTemplateId =
    row.approveQuestionnaireFormTemplateId;
  dto.approvalNotificationToRequester = row.approvalNotificationToRequester;
  dto.approvalNotificationToNextApprover =
    row.approvalNotificationToNextApprover;
  dto.esignEnabled = row.esignEnabled;
  dto.witnessEsignRequired = row.witnessEsignRequired;
  dto.rejectCommentsRequired = row.rejectCommentsRequired;
  dto.rejectQuestionnairePopup = row.rejectQuestionnairePopup;
  dto.rejectQuestionnaireFormTemplateId = row.rejectQuestionnaireFormTemplateId;
  dto.referbackCommentsRequired = row.referbackCommentsRequired;
  dto.referbackReinitiateFlow = row.referbackReinitiateFlow;
  return dto;
}

export function mapDetail(row: {
  id: string;
  name: string;
  description: string | null;
  status: string;
  isActive: boolean;
  versionNumber: number;
  formTemplateId: string;
  formTypeId?: string | null;
  createdAt: Date;
  updatedAt: Date;
  createdBy: string | null;
  formTemplates: { id: string; title: string; formTypeId?: string } | null;
  formTypes?: { id: string; code: string; name: string } | null;
  workflowLevels: Array<{
    id: string;
    levelOrder: number;
    roleId: string | null;
    approverType: string;
    businessLogicEnabled: boolean;
    conditionMatch: string;
    delegationApproval: boolean;
    delegationApproverId: string | null;
    roles: { id: string; code: string; name: string } | null;
    workflowBusinessConditions: Array<{
      id: string;
      formTemplateFieldId: string;
      operatorType: string;
      fieldValueText: string | null;
      fieldDateValue: Date | null;
      fieldValueFrom: number | null;
      fieldValueTo: number | null;
      fieldDateFrom: Date | null;
      fieldDateTo: Date | null;
      formFields: {
        id: string;
        fieldKey: string | null;
        label: string | null;
      } | null;
    }>;
    workflowLevelOptions: {
      slaEnabled: boolean;
      slaDuration: number | null;
      slaUnit: string | null;
      slaAutoApprove: boolean;
      slaEscalateToManager: boolean;
      approveCommentsRequired: boolean;
      groupApprovalResolution: string;
      approveQuestionnairePopup: boolean;
      approveQuestionnaireFormTemplateId: string | null;
      approvalNotificationToRequester: boolean;
      approvalNotificationToNextApprover: boolean;
      esignEnabled: boolean;
      witnessEsignRequired: boolean;
      rejectCommentsRequired: boolean;
      rejectQuestionnairePopup: boolean;
      rejectQuestionnaireFormTemplateId: string | null;
      referbackCommentsRequired: boolean;
      referbackReinitiateFlow: string | null;
    } | null;
  }>;
}): GetWorkflowSetupResponseDto {
  const dto = new GetWorkflowSetupResponseDto();
  dto.id = row.id;
  dto.name = row.name;
  dto.description = row.description;
  dto.status = row.isActive ? row.status : 'inactive';
  dto.versionNumber = row.versionNumber;
  dto.formTemplateId = row.formTemplateId;
  dto.formTypeId =
    row.formTypeId ?? row.formTypes?.id ?? row.formTemplates?.formTypeId ?? null;
  dto.formTypeCode = row.formTypes?.code ?? null;
  dto.formTemplate = row.formTemplates
    ? { id: row.formTemplates.id, title: row.formTemplates.title }
    : null;
  dto.createdAt = row.createdAt.toISOString();
  dto.updatedAt = row.updatedAt.toISOString();
  dto.createdBy = row.createdBy;
  dto.levels = row.workflowLevels.map((level) => {
    const levelDto = new WorkflowLevelResponseDto();
    levelDto.id = level.id;
    levelDto.levelOrder = level.levelOrder;
    levelDto.roleId = level.roleId;
    levelDto.roleCode = level.roles?.code ?? null;
    levelDto.roleName = level.roles?.name ?? null;
    levelDto.approverType = level.approverType;
    levelDto.businessLogicEnabled = level.businessLogicEnabled;
    levelDto.conditionMatch =
      level.conditionMatch === 'any' ? 'any' : 'all';
    levelDto.delegationApproval = level.delegationApproval;
    levelDto.delegationApproverId = level.delegationApproverId;
    levelDto.conditions = level.workflowBusinessConditions.map(mapCondition);
    levelDto.options = level.workflowLevelOptions
      ? mapOptions(level.workflowLevelOptions)
      : null;
    return levelDto;
  });
  return dto;
}

export function mapSaveResponse(
  row: {
    id: string;
    name: string;
    status: string;
    versionNumber: number;
    formTemplateId: string;
  },
  message: string,
): SaveWorkflowSetupResponseDto {
  const dto = new SaveWorkflowSetupResponseDto();
  dto.id = row.id;
  dto.name = row.name;
  dto.status = row.status as 'draft' | 'published';
  dto.versionNumber = row.versionNumber;
  dto.formTemplateId = row.formTemplateId;
  dto.message = message;
  return dto;
}

export function normalizeCondition(
  condition: WorkflowConditionDto,
): WorkflowConditionDto {
  return {
    formTemplateFieldId: condition.formTemplateFieldId,
    operatorType: condition.operatorType,
    fieldValueText: condition.fieldValueText ?? null,
    fieldDateValue: condition.fieldDateValue ?? null,
    fieldValueFrom: condition.fieldValueFrom ?? null,
    fieldValueTo: condition.fieldValueTo ?? null,
    fieldDateFrom: condition.fieldDateFrom ?? null,
    fieldDateTo: condition.fieldDateTo ?? null,
  };
}

export function sortLevels(levels: WorkflowLevelDto[]): WorkflowLevelDto[] {
  return [...levels].sort((a, b) => a.levelOrder - b.levelOrder);
}
