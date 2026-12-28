import {
  defaultMetadataStep,
  type MetadataWorkflow,
  type MetadataWorkflowStep,
} from '@clm/workflow';
import {
  isEvaluationFormType,
  isProposalsFormType,
  isRfpFormType,
} from '../../../features/form-builder/lib/form-catalog.js';

export type WorkflowDesignerProfile = {
  usesEvalActionLabels: boolean;
  defaultStepName: (index: number) => string;
  lockToSingleStep: boolean;
  disableAddRule: boolean;
  disableApproveOptions: boolean;
  disableRejectOptions: boolean;
  disableDelegationToggle: boolean;
  lockResumeToResume: boolean;
  disableEsign: boolean;
  disableDeliverySection: boolean;
  lockRejectBlock: boolean;
  lockReferbackBlock: boolean;
  lockDelegationBlock: boolean;
};

const DEFAULT_PROFILE: WorkflowDesignerProfile = {
  usesEvalActionLabels: false,
  defaultStepName: (index) => `Approval ${index}`,
  lockToSingleStep: false,
  disableAddRule: false,
  disableApproveOptions: false,
  disableRejectOptions: false,
  disableDelegationToggle: false,
  lockResumeToResume: false,
  disableEsign: false,
  disableDeliverySection: false,
  lockRejectBlock: false,
  lockReferbackBlock: false,
  lockDelegationBlock: false,
};

export function workflowDesignerProfile(
  formTypeCode: string | null | undefined,
): WorkflowDesignerProfile {
  if (isRfpFormType(formTypeCode)) {
    return {
      ...DEFAULT_PROFILE,
      disableEsign: true,
    };
  }
  if (isProposalsFormType(formTypeCode)) {
    return {
      ...DEFAULT_PROFILE,
      usesEvalActionLabels: true,
      disableAddRule: true,
      disableApproveOptions: true,
      disableRejectOptions: true,
      disableDelegationToggle: true,
      lockResumeToResume: true,
      disableEsign: true,
    };
  }
  if (isEvaluationFormType(formTypeCode)) {
    return {
      ...DEFAULT_PROFILE,
      usesEvalActionLabels: true,
      defaultStepName: () => 'Evaluate',
      lockToSingleStep: true,
      disableAddRule: true,
      disableApproveOptions: true,
      disableRejectOptions: true,
      disableDelegationToggle: true,
      lockResumeToResume: true,
      disableEsign: true,
      disableDeliverySection: true,
      lockRejectBlock: true,
      lockReferbackBlock: true,
      lockDelegationBlock: true,
    };
  }
  return DEFAULT_PROFILE;
}

export function applyProfileDefaults(
  step: MetadataWorkflowStep,
  profile: WorkflowDesignerProfile,
): MetadataWorkflowStep {
  const next: MetadataWorkflowStep = {
    ...step,
    action: {
      ...step.action,
      approve: { ...step.action?.approve },
      reject: { ...step.action?.reject },
      referback: { ...step.action?.referback },
      delegation: {
        enabled: step.action?.delegation?.enabled ?? false,
        ...step.action?.delegation,
      },
    },
    automation: { ...step.automation },
  };

  if (profile.disableApproveOptions) {
    next.action = {
      ...next.action,
      approve: {
        ...next.action?.approve,
        slaEnabled: false,
        onSlaMiss: undefined,
        commentsRequired: false,
        questionnaireRequired: false,
        questionnaireFormId: undefined,
        groupApprover: 'anyone',
      },
    };
  }

  if (profile.disableEsign || profile.disableDeliverySection) {
    next.automation = {
      ...next.automation,
      digitalSign: false,
      witness: undefined,
    };
  }

  if (profile.lockResumeToResume) {
    next.action = {
      ...next.action,
      referback: {
        ...next.action?.referback,
        resumeMode: 'resume',
      },
    };
  }

  if (profile.lockReferbackBlock) {
    next.action = {
      ...next.action,
      referback: {
        ...next.action?.referback,
        enabled: false,
        resumeMode: 'resume',
      },
    };
  }

  if (profile.lockDelegationBlock) {
    next.action = {
      ...next.action,
      delegation: {
        ...next.action?.delegation,
        enabled: false,
      },
    };
  }

  if (profile.lockRejectBlock) {
    next.action = {
      ...next.action,
      reject: {
        ...next.action?.reject,
        commentsRequired: false,
        questionnaireRequired: false,
        questionnaireFormId: undefined,
      },
    };
  }

  return next;
}

export function resetWorkflowForFormType(
  workflow: MetadataWorkflow,
  formTypeCode: string,
): MetadataWorkflow {
  const profile = workflowDesignerProfile(formTypeCode);
  if (profile.lockToSingleStep) {
    return {
      ...workflow,
      steps: [
        applyProfileDefaults(
          defaultMetadataStep({
            name: profile.defaultStepName(1),
            sequence: 1,
          }),
          profile,
        ),
      ],
    };
  }
  return {
    ...workflow,
    steps: workflow.steps.map((_, i) =>
      applyProfileDefaults(
        defaultMetadataStep({
          name: profile.defaultStepName(i + 1),
          sequence: i + 1,
        }),
        profile,
      ),
    ),
  };
}
