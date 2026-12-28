import { evaluateLevelConditions } from './condition-evaluator.js';
import type { FormFieldValue, WorkflowLevelInput } from './types.js';

/**
 * Active levels that pass business conditions, ordered by levelOrder.
 * Levels with businessLogicEnabled=false (or no conditions) always match.
 */
export function matchWorkflowLevels(
  levels: WorkflowLevelInput[],
  fieldValues: FormFieldValue[],
): WorkflowLevelInput[] {
  return levels
    .filter((level) => level.isActive !== false)
    .filter((level) => {
      if (!level.businessLogicEnabled) return true;
      return evaluateLevelConditions(
        level.conditions,
        fieldValues,
        level.conditionMatch,
      );
    })
    .sort((a, b) => a.levelOrder - b.levelOrder);
}
