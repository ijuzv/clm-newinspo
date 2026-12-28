import { approverSummary, type MetadataWorkflowStep } from '@clm/workflow';
import type { WorkflowDirectory } from '../../../lib/workflow-setups-api.js';
import { formRuleCount } from '../condition-attrs.js';

export type StepConfigSummary = {
  role: string;
  conditions: string;
  flags: string[];
};

function endsOnReject(step: MetadataWorkflowStep): boolean {
  if (step.action?.reject?.endEntireFlow === false) return false;
  if (step.stopOnReject === false) return false;
  return true;
}

export function buildStepConfigSummary(
  step: MetadataWorkflowStep,
  directory: WorkflowDirectory,
  labels: {
    always: string;
    rules: (count: number) => string;
    disabled: string;
    notify: string;
    esign: string;
    noEsign: string;
    referback: string;
    delegation: string;
    endOnReject: string;
    returnSubmitter: string;
  },
): StepConfigSummary {
  const role =
    directory.roles.find(
      (candidate) =>
        candidate.code === step.approverConfig.roleCode ||
        candidate.id === step.approverConfig.roleId,
    )?.label ??
    step.approverConfig.roleCode ??
    approverSummary(step);

  const ruleCount = formRuleCount(step.includeWhen);
  const conditions = ruleCount ? labels.rules(ruleCount) : labels.always;

  const flags: string[] = [];
  if (!step.enabled) flags.push(labels.disabled);
  if (step.action?.delegation?.enabled) flags.push(labels.delegation);
  flags.push(endsOnReject(step) ? labels.endOnReject : labels.returnSubmitter);
  if (step.action?.referback?.enabled) flags.push(labels.referback);
  if (
    step.automation?.mailNotification ||
    (step.automation?.notifyTargets?.length ?? 0) > 0
  ) {
    flags.push(labels.notify);
  }
  flags.push(step.automation?.digitalSign ? labels.esign : labels.noEsign);

  return { role, conditions, flags };
}
