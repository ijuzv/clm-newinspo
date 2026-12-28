import { WORKFLOW_LEVEL_APPROVER_TYPE } from '../constants/status.js';
import type { WorkflowLevelInput } from './types.js';

/** Requestor managers at submit time — used to skip RM levels when none assigned. */
export type RequestorManagerIds = {
  primaryManagerId: string | null;
  secondaryManagerId: string | null;
};

export function requestorHasReportingManager(
  managers: RequestorManagerIds,
): boolean {
  return !!(
    managers.primaryManagerId?.trim() || managers.secondaryManagerId?.trim()
  );
}

/**
 * Frozen: no primary/secondary manager → drop reporting_manager levels from the plan.
 * Caller should log skippedWorkflowLevelIds (Nest Logger in instantiation service).
 */
export function filterSkippedReportingManagerLevels(
  matched: WorkflowLevelInput[],
  managers: RequestorManagerIds,
): { included: WorkflowLevelInput[]; skippedWorkflowLevelIds: string[] } {
  if (requestorHasReportingManager(managers)) {
    return { included: matched, skippedWorkflowLevelIds: [] };
  }

  const included: WorkflowLevelInput[] = [];
  const skippedWorkflowLevelIds: string[] = [];
  for (const level of matched) {
    if (
      level.approverType === WORKFLOW_LEVEL_APPROVER_TYPE.REPORTING_MANAGER
    ) {
      skippedWorkflowLevelIds.push(level.id);
    } else {
      included.push(level);
    }
  }
  return { included, skippedWorkflowLevelIds };
}
