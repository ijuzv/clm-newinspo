/**
 * ponytail: tiny assert-based self-check for metadata ↔ setup mapping.
 * Run: pnpm exec tsx apps/client-web/src/components/workflow-builder/lib/workflow-setup-mapper.check.ts
 * Ceiling: does not cover every operator/role edge.
 */
import {
  createRuleGroup,
  defaultMetadataStep,
  defaultMetadataWorkflow,
  validateMetadataStep,
} from '@clm/workflow';
import {
  metadataToSaveBody,
  setupToMetadata,
} from './workflow-setup-mapper.js';
import type { GetWorkflowSetupResult } from '../../../lib/workflow-setups-api.js';
import {
  ATTR_DEPARTMENT,
  ATTR_REPORTING_MANAGER,
  isDepartmentAttr,
  isReportingManagerAttr,
} from '../condition-attrs.js';
import { createMsaWorkflowTemplate } from './workflow-templates.js';

const metadata = defaultMetadataWorkflow();
metadata.steps = [
  defaultMetadataStep({
    name: 'Legal',
    sequence: 1,
    approverType: 'role',
    approverConfig: { roleCode: 'LEGAL' },
    includeWhen: createRuleGroup({
      match: 'all',
      rules: [
        {
          id: 'r1',
          attribute: ATTR_REPORTING_MANAGER,
          operator: 'equals',
          value: '1',
        },
      ],
    }),
  }),
];

const body = metadataToSaveBody({
  name: 'Test WF',
  formTemplateId: '11111111-1111-1111-1111-111111111111',
  status: 'draft',
  metadata,
  formFields: [],
});

if (body.levels.length !== 1) throw new Error('expected 1 level');
if (body.levels[0]!.roleCode !== 'LEGAL') throw new Error('roleCode lost');
if (body.levels[0]!.delegationApproval !== true) {
  throw new Error('delegation should default on for new steps');
}
if (body.levels[0]!.delegationApproverId !== null) {
  throw new Error('delegationApproverId must always be null');
}
if (body.levels[0]!.approverType !== 'reporting_manager') {
  throw new Error('RM checkbox should map to reporting_manager');
}
if (body.levels[0]!.options?.groupApprovalResolution !== 'anyone') {
  throw new Error('RM should force groupApprovalResolution to anyone');
}
if (
  body.levels[0]!.options?.approvalNotificationToRequester !== true ||
  body.levels[0]!.options?.approvalNotificationToNextApprover !== true
) {
  throw new Error('notification targets must always persist as true');
}

const deptMeta = defaultMetadataWorkflow();
deptMeta.steps = [
  defaultMetadataStep({
    name: 'CFO',
    sequence: 1,
    approverType: 'role',
    approverConfig: { roleCode: 'CFO' },
    includeWhen: createRuleGroup({
      match: 'all',
      rules: [
        {
          id: 'r2',
          attribute: ATTR_DEPARTMENT,
          operator: 'exists',
          value: true,
        },
      ],
    }),
  }),
];
const deptBody = metadataToSaveBody({
  name: 'Dept WF',
  formTemplateId: '11111111-1111-1111-1111-111111111111',
  status: 'draft',
  metadata: deptMeta,
  formFields: [],
});
if (deptBody.levels[0]!.approverType !== 'department_based') {
  throw new Error('Department checkbox should map to department_based');
}

const roleOnlyMeta = defaultMetadataWorkflow();
roleOnlyMeta.steps = [
  defaultMetadataStep({
    name: 'EGM',
    sequence: 1,
    approverType: 'role',
    approverConfig: { roleCode: 'EGM' },
    includeWhen: createRuleGroup({ match: 'all', rules: [] }),
  }),
];
const roleOnlyBody = metadataToSaveBody({
  name: 'Role WF',
  formTemplateId: '11111111-1111-1111-1111-111111111111',
  status: 'draft',
  metadata: roleOnlyMeta,
  formFields: [],
});
if (roleOnlyBody.levels[0]!.approverType !== 'role_based') {
  throw new Error('Empty scope should map to role_based');
}

const approveModalMeta = defaultMetadataWorkflow();
approveModalMeta.steps = [
  defaultMetadataStep({
    name: 'Legal',
    sequence: 1,
    approverType: 'role',
    approverConfig: { roleCode: 'LEGAL' },
    action: {
      approve: {
        commentsRequired: true,
        questionnaireRequired: true,
        questionnaireFormId: '33333333-3333-3333-3333-333333333333',
      },
      reject: {
        commentsRequired: true,
        questionnaireRequired: false,
      },
      referback: {
        enabled: true,
        commentsRequired: true,
        resumeMode: 'resume',
      },
    },
  }),
];
const approveModalBody = metadataToSaveBody({
  name: 'Approve Modal WF',
  formTemplateId: '11111111-1111-1111-1111-111111111111',
  status: 'draft',
  metadata: approveModalMeta,
  formFields: [],
});
const approveOpts = approveModalBody.levels[0]!.options;
if (approveOpts?.approveCommentsRequired !== true) {
  throw new Error('approveCommentsRequired must persist from designer');
}
if (approveOpts?.approveQuestionnairePopup !== true) {
  throw new Error('approveQuestionnairePopup must persist from designer');
}
if (
  approveOpts?.approveQuestionnaireFormTemplateId !==
  '33333333-3333-3333-3333-333333333333'
) {
  throw new Error('approveQuestionnaireFormTemplateId must persist');
}
if (approveOpts?.rejectCommentsRequired !== true) {
  throw new Error('rejectCommentsRequired must persist from designer');
}
if (approveOpts?.referbackCommentsRequired !== true) {
  throw new Error('referbackCommentsRequired must persist from designer');
}

const fakeSetup: GetWorkflowSetupResult = {
  id: '22222222-2222-2222-2222-222222222222',
  name: 'Test WF',
  description: null,
  status: 'draft',
  versionNumber: 1,
  formTemplateId: body.formTemplateId,
  formTemplate: { id: body.formTemplateId, title: 'Form' },
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  createdBy: null,
  levels: [
    {
      id: '33333333-3333-3333-3333-333333333333',
      levelOrder: 1,
      roleId: null,
      roleCode: 'LEGAL',
      roleName: 'Legal',
      approverType: 'reporting_manager',
      businessLogicEnabled: false,
      delegationApproval: false,
      delegationApproverId: null,
      conditions: [],
      options: null,
    },
  ],
};

const roundTrip = setupToMetadata(fakeSetup);
if (roundTrip.steps.length !== 1) throw new Error('round-trip steps');
if (roundTrip.steps[0]!.approverConfig.roleCode !== 'LEGAL') {
  throw new Error('round-trip roleCode');
}
const loadedRules = roundTrip.steps[0]!.includeWhen?.rules ?? [];
if (!loadedRules.some((r) => isReportingManagerAttr(r.attribute))) {
  throw new Error('RM checkbox not restored from reporting_manager');
}
if (roundTrip.steps[0]!.approverType !== 'role') {
  throw new Error('loaded RM step must stay approverType role for designer');
}
if (validateMetadataStep(roundTrip.steps[0]!).length) {
  throw new Error('loaded RM step must pass designer validation');
}

const deptSetup: GetWorkflowSetupResult = {
  ...fakeSetup,
  levels: [
    {
      ...fakeSetup.levels[0]!,
      approverType: 'department_based',
      roleCode: 'CFO',
      roleName: 'CFO',
    },
  ],
};
const deptLoaded = setupToMetadata(deptSetup);
const deptRules = deptLoaded.steps[0]!.includeWhen?.rules ?? [];
if (!deptRules.some((r) => isDepartmentAttr(r.attribute))) {
  throw new Error('Department checkbox not restored from department_based');
}

const roleBasedSetup: GetWorkflowSetupResult = {
  ...fakeSetup,
  levels: [
    {
      ...fakeSetup.levels[0]!,
      approverType: 'role_based',
      roleCode: 'EGM',
      roleName: 'EGM',
    },
  ],
};
const roleLoaded = setupToMetadata(roleBasedSetup);
const roleScopeRules = roleLoaded.steps[0]!.includeWhen?.rules ?? [];
if (
  roleScopeRules.some(
    (r) => isDepartmentAttr(r.attribute) || isReportingManagerAttr(r.attribute),
  )
) {
  throw new Error('role_based must not restore dept/RM scope rules');
}

const exclusiveMeta = defaultMetadataWorkflow();
exclusiveMeta.steps = [
  defaultMetadataStep({
    name: 'Both',
    sequence: 1,
    approverType: 'role',
    approverConfig: { roleCode: 'LEGAL' },
    action: {
      approve: {
        slaEnabled: true,
        slaDuration: 24,
        slaUnit: 'hours',
        onSlaMiss: 'auto_approve',
      },
    },
    automation: { digitalSign: true, witness: true },
  }),
];
const exclusiveBody = metadataToSaveBody({
  name: 'Exclusive',
  formTemplateId: '11111111-1111-1111-1111-111111111111',
  status: 'draft',
  metadata: exclusiveMeta,
  formFields: [],
});
const exclusiveOpts = exclusiveBody.levels[0]!.options;
if (!exclusiveOpts?.slaEnabled || exclusiveOpts.esignEnabled) {
  throw new Error('SLA must win over e-sign when both are set on save');
}
if (exclusiveOpts.witnessEsignRequired) {
  throw new Error('witness must be off when SLA wins over e-sign');
}

const msaBody = metadataToSaveBody({
  name: 'MSA approval',
  formTemplateId: '11111111-1111-1111-1111-111111111111',
  status: 'draft',
  metadata: createMsaWorkflowTemplate(),
  formFields: [
    {
      id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
      type: 'select',
      label: 'Approval type',
      fieldKey: 'approval_type',
    },
    {
      id: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
      type: 'currency',
      label: 'Contract value (OMR)',
      fieldKey: 'contract_value_omr',
    },
  ],
});

const msaConditions = msaBody.levels.flatMap((level) =>
  (level.conditions ?? []).map((condition) => ({
    roleCode: level.roleCode,
    ...condition,
  })),
);
const conditionFor = (roleCode: string) =>
  msaConditions.find((condition) => condition.roleCode === roleCode);

if (
  msaConditions.length !== 4 ||
  conditionFor('EXECUTIVE_GENERAL_MANAGER')?.fieldValueText !==
    'Deed of Novation' ||
  conditionFor('FINANCE')?.fieldValueFrom !== 20_000 ||
  conditionFor('CFO')?.fieldValueFrom !== 100_000 ||
  conditionFor('CEO')?.fieldValueFrom !== 250_000
) {
  throw new Error('MSA starter conditions no longer align with form fields');
}

console.log('workflow-setup-mapper.check: ok');
