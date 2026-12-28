import {
  createRuleGroup,
  createStepId,
  defaultMetadataStep,
  defaultMetadataWorkflow,
  syncStepActionCompileFields,
  type MetadataWorkflow,
  type MetadataWorkflowStep,
  type RuleOperator,
  type WorkflowRule,
} from '@clm/workflow';
import type { FormField } from '../../../features/form-builder/lib/form-types.js';
import type {
  ApproverType,
  GetWorkflowSetupResult,
  OperatorType,
  SaveWorkflowSetupBody,
  WorkflowLevelDto,
  WorkflowLevelOptionsDto,
  WorkflowSetupStatus,
} from '../../../lib/workflow-setups-api.js';
import {
  ATTR_DEPARTMENT,
  ATTR_REPORTING_MANAGER,
  isDepartmentAttr,
  isFormAttr,
  isReportingManagerAttr,
  newRuleId,
} from '../condition-attrs.js';

const OPERATOR_TO_DB: Partial<Record<RuleOperator, OperatorType>> = {
  equals: 'equals',
  not_equals: 'not_equals',
  greater_than: 'greater_than',
  greater_than_or_equal: 'greater_than_equals',
  less_than: 'less_than',
  less_than_or_equal: 'less_than_equals',
  contains: 'contains',
  not_contains: 'not_contains',
  missing: 'missing',
  exists: 'exists',
};

const OPERATOR_FROM_DB: Record<string, RuleOperator> = {
  equals: 'equals',
  not_equals: 'not_equals',
  greater_than: 'greater_than',
  greater_than_equals: 'greater_than_or_equal',
  less_than: 'less_than',
  less_than_equals: 'less_than_or_equal',
  contains: 'contains',
  not_contains: 'not_contains',
  missing: 'missing',
  exists: 'exists',
};

/**
 * Role-scope checkboxes live in includeWhen as system.* rules.
 * Persisted on workflowLevels.approverType (role_based | department_based | reporting_manager).
 * If both checkboxes are on, reporting_manager wins (single column).
 */
function mapApproverType(step: MetadataWorkflowStep): ApproverType {
  const rules = step.includeWhen?.rules ?? [];
  if (rules.some((r) => isReportingManagerAttr(r.attribute))) {
    return 'reporting_manager';
  }
  if (rules.some((r) => isDepartmentAttr(r.attribute))) {
    return 'department_based';
  }
  if (step.approverType === 'manager_hierarchy') return 'reporting_manager';
  // Neither scope checkbox — role-only queue (any user with level role).
  return 'role_based';
}

/** Rebuild role-scope checkboxes from persisted approverType. */
function scopeRulesFromApproverType(approverType: string): WorkflowRule[] {
  if (approverType === 'reporting_manager') {
    return [
      {
        id: newRuleId(),
        attribute: ATTR_REPORTING_MANAGER,
        operator: 'equals',
        value: '1',
      },
    ];
  }
  if (approverType === 'department_based') {
    return [
      {
        id: newRuleId(),
        attribute: ATTR_DEPARTMENT,
        operator: 'exists',
        value: true,
      },
    ];
  }
  // role_based — no system scope rules (designer checkboxes off).
  return [];
}

function mapOptions(step: MetadataWorkflowStep): WorkflowLevelOptionsDto {
  const approve = step.action?.approve;
  const reject = step.action?.reject;
  const referback = step.action?.referback;
  const auto = step.automation;
  const rmOn = (step.includeWhen?.rules ?? []).some((r) =>
    isReportingManagerAttr(r.attribute),
  );
  const slaUnit =
    approve?.slaUnit === 'days'
      ? 'days'
      : approve?.slaUnit === 'hours'
        ? 'hours'
        : approve?.slaUnit === 'minutes'
          ? 'hours'
          : null;

  // ponytail: SLA and e-sign are mutually exclusive; SLA wins if both set.
  const slaEnabled = !!approve?.slaEnabled;
  const esignEnabled = !!auto?.digitalSign && !slaEnabled;

  return {
    slaEnabled,
    slaDuration: approve?.slaDuration ?? approve?.slaHours ?? null,
    slaUnit,
    slaAutoApprove: approve?.onSlaMiss === 'auto_approve',
    slaEscalateToManager: approve?.onSlaMiss === 'escalate_reporting_manager',
    approveCommentsRequired: !!approve?.commentsRequired,
    groupApprovalResolution: rmOn
      ? 'anyone'
      : (approve?.groupApprover ?? 'anyone'),
    approveQuestionnairePopup: !!approve?.questionnaireRequired,
    approveQuestionnaireFormTemplateId: approve?.questionnaireFormId ?? null,
    approvalNotificationToRequester: true,
    approvalNotificationToNextApprover: true,
    esignEnabled,
    witnessEsignRequired: esignEnabled && !!auto?.witness,
    rejectCommentsRequired: !!reject?.commentsRequired,
    rejectQuestionnairePopup: !!reject?.questionnaireRequired,
    rejectQuestionnaireFormTemplateId: reject?.questionnaireFormId ?? null,
    referbackCommentsRequired: !!referback?.commentsRequired,
    referbackReinitiateFlow: referback?.resumeMode ?? null,
  };
}

function mapConditions(
  step: MetadataWorkflowStep,
  formFields: FormField[],
): WorkflowLevelDto['conditions'] {
  const rules = step.includeWhen?.rules ?? [];
  const byKey = new Map(
    formFields.filter((f) => f.fieldKey).map((f) => [f.fieldKey!, f.id]),
  );

  const conditions = [];
  for (const rule of rules) {
    if (!isFormAttr(rule.attribute)) continue;
    const fieldKey = rule.attribute.replace(/^form\./, '');
    const fieldId = byKey.get(fieldKey);
    if (!fieldId) continue;
    const operatorType = OPERATOR_TO_DB[rule.operator];
    if (!operatorType) continue;

    const value = rule.value;
    if (typeof value === 'number') {
      conditions.push({
        formTemplateFieldId: fieldId,
        operatorType,
        fieldValueFrom: value,
        fieldValueText: String(value),
      });
    } else {
      conditions.push({
        formTemplateFieldId: fieldId,
        operatorType,
        fieldValueText: value == null ? null : String(value),
      });
    }
  }
  return conditions;
}

/** Build relational save payload from the designer metadata model. */
export function metadataToSaveBody(input: {
  id?: string;
  name: string;
  description?: string;
  formTemplateId: string;
  formTypeId?: string | null;
  status: WorkflowSetupStatus;
  metadata: MetadataWorkflow;
  formFields: FormField[];
}): SaveWorkflowSetupBody {
  const enabled = input.metadata.steps.filter((s) => s.enabled !== false);
  const levels: WorkflowLevelDto[] = enabled.map((step, index) => {
    const conditions = mapConditions(step, input.formFields);
    return {
      name: step.name,
      levelOrder: step.sequence || index + 1,
      roleCode: step.approverConfig.roleCode ?? null,
      roleId: step.approverConfig.roleId ?? null,
      approverType: mapApproverType(step),
      // Only form-field rules gate inclusion; system.* rules set approverType only.
      businessLogicEnabled: (conditions?.length ?? 0) > 0,
      conditionMatch:
        step.includeWhen?.match === 'any' ? 'any' : 'all',
      delegationApproval: !!step.action?.delegation?.enabled,
      // Designer no longer captures a fixed delegate; column kept in DB unused.
      delegationApproverId: null,
      conditions,
      options: mapOptions(step),
    };
  });

  return {
    id: input.id,
    name: input.name,
    formTemplateId: input.formTemplateId,
    formTypeId: input.formTypeId ?? null,
    description: input.description ?? null,
    status: input.status,
    levels,
  };
}

function optionsToStepAction(
  options: WorkflowLevelOptionsDto | null | undefined,
): MetadataWorkflowStep['action'] {
  if (!options) return undefined;
  // ponytail: SLA wins over e-sign when both were persisted (matches save).
  const slaEnabled = !!options.slaEnabled;
  return {
    approve: {
      slaEnabled,
      slaDuration: options.slaDuration ?? undefined,
      slaUnit:
        options.slaUnit === 'days' || options.slaUnit === 'hours'
          ? options.slaUnit
          : 'hours',
      onSlaMiss: slaEnabled
        ? options.slaAutoApprove
          ? 'auto_approve'
          : options.slaEscalateToManager
            ? 'escalate_reporting_manager'
            : undefined
        : undefined,
      groupApprover: options.groupApprovalResolution,
      commentsRequired: options.approveCommentsRequired,
      questionnaireRequired: options.approveQuestionnairePopup,
      questionnaireFormId:
        options.approveQuestionnaireFormTemplateId ?? undefined,
    },
    reject: {
      endEntireFlow: true,
      commentsRequired: options.rejectCommentsRequired,
      questionnaireRequired: options.rejectQuestionnairePopup,
      questionnaireFormId:
        options.rejectQuestionnaireFormTemplateId ?? undefined,
    },
    referback: {
      enabled: true,
      resumeMode: options.referbackReinitiateFlow ?? 'resume',
      commentsRequired: options.referbackCommentsRequired,
    },
  };
}

function optionsToAutomation(
  options: WorkflowLevelOptionsDto | null | undefined,
): MetadataWorkflowStep['automation'] {
  if (!options) return undefined;
  const notifyTargets: Array<'requestor' | 'next_level_approvers'> = [];
  if (options.approvalNotificationToRequester !== false) {
    notifyTargets.push('requestor');
  }
  if (options.approvalNotificationToNextApprover !== false) {
    notifyTargets.push('next_level_approvers');
  }
  // ponytail: SLA wins over e-sign when both were persisted (matches save).
  const esignEnabled = !!options.esignEnabled && !options.slaEnabled;
  return {
    mailNotification: notifyTargets.length > 0,
    notifyTargets,
    digitalSign: esignEnabled,
    witness: esignEnabled && !!options.witnessEsignRequired,
  };
}

/** Rebuild designer metadata from a persisted workflow setup. */
export function setupToMetadata(
  setup: GetWorkflowSetupResult,
): MetadataWorkflow {
  const steps: MetadataWorkflowStep[] = setup.levels.map((level) => {
    const formRules: WorkflowRule[] = level.conditions.map((c) => {
      const fieldKey = c.formField?.fieldKey;
      const attribute = fieldKey ? `form.${fieldKey}` : c.formTemplateFieldId;
      const operator =
        OPERATOR_FROM_DB[c.operatorType as OperatorType] ?? 'equals';
      const value = c.fieldValueFrom ?? c.fieldValueText ?? undefined;
      return {
        id: c.id,
        attribute,
        operator,
        value,
      };
    });

    // System scope rules are not in workflowBusinessConditions — restore from approverType.
    const rules = [
      ...scopeRulesFromApproverType(level.approverType),
      ...formRules.filter((r) => isFormAttr(r.attribute)),
    ];

    // Designer always uses role + includeWhen scope checkboxes (not manager_hierarchy).
    const step = defaultMetadataStep({
      id: level.id || createStepId(),
      sequence: level.levelOrder,
      name: level.roleName || level.roleCode || `Step ${level.levelOrder}`,
      approverType: 'role',
      approverConfig: {
        roleCode: level.roleCode ?? undefined,
        roleId: level.roleId ?? undefined,
      },
      enabled: true,
      includeWhen: createRuleGroup({
        match: level.conditionMatch === 'any' ? 'any' : 'all',
        rules,
      }),
      action: {
        ...optionsToStepAction(level.options),
        delegation: {
          enabled: level.delegationApproval,
        },
      },
      automation: optionsToAutomation(level.options),
    });

    return syncStepActionCompileFields(step);
  });

  return {
    ...defaultMetadataWorkflow(),
    steps,
  };
}
