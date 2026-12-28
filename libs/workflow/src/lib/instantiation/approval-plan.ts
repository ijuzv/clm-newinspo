import {
  GROUP_APPROVAL_RESOLUTION,
  SLA_UNIT,
  SUBMISSION_APPROVAL_STATUS,
  WORKFLOW_LEVEL_APPROVER_TYPE,
} from '../constants/status.js';
import { filterSkippedReportingManagerLevels } from './reporting-manager-skip.js';
import { matchWorkflowLevels } from './level-matcher.js';
import type {
  ApprovalPlanRow,
  BuildApprovalPlanInput,
  LevelOptionsInput,
  WorkflowLevelInput,
} from './types.js';

const MS = {
  hour: 3_600_000,
  day: 86_400_000,
  week: 604_800_000,
} as const;

export function computeSlaExceedsAt(
  options: LevelOptionsInput | null | undefined,
  now: Date,
): Date | null {
  if (!options?.slaEnabled) return null;
  const duration = options.slaDuration;
  if (duration == null || duration <= 0) return null;

  const unit = options.slaUnit ?? SLA_UNIT.HOURS;
  const ms =
    unit === SLA_UNIT.DAYS
      ? MS.day
      : unit === SLA_UNIT.WEEKS
        ? MS.week
        : MS.hour;

  return new Date(now.getTime() + duration * ms);
}

function resolveDepartmentId(
  level: WorkflowLevelInput,
  departmentId: string | null | undefined,
): string | null {
  // Only department_based scopes approval to form submission department + role.
  if (level.approverType === WORKFLOW_LEVEL_APPROVER_TYPE.DEPARTMENT_BASED) {
    return departmentId ?? null;
  }
  return null;
}

function resolveIsReportingManager(level: WorkflowLevelInput): boolean {
  return level.approverType === WORKFLOW_LEVEL_APPROVER_TYPE.REPORTING_MANAGER;
}

function snapshotOptions(options: LevelOptionsInput | null | undefined) {
  return {
    slaEnabled: !!options?.slaEnabled,
    slaDuration: options?.slaDuration ?? null,
    slaUnit: options?.slaUnit ?? null,
    slaAutoApproveEnabled: !!options?.slaAutoApprove,
    slaEsclateToManager: !!options?.slaEscalateToManager,
    groupApprovalResolution:
      options?.groupApprovalResolution ?? GROUP_APPROVAL_RESOLUTION.ANYONE,
    approveCommentsRequired: !!options?.approveCommentsRequired,
    approveQuestionairePopup: !!options?.approveQuestionnairePopup,
    approveQuestionnaireFormTemplateId:
      options?.approveQuestionnaireFormTemplateId ?? null,
    approvalNotificationToRequester:
      options?.approvalNotificationToRequester !== false,
    approvalNotificationToNextApprover:
      options?.approvalNotificationToNextApprover !== false,
    esignEnabled: !!options?.esignEnabled,
    witnessEsignEnabled: !!options?.witnessEsignRequired,
    rejectCommentsRequired: !!options?.rejectCommentsRequired,
    rejectQuestionnairePopup: !!options?.rejectQuestionnairePopup,
    rejectQuestionnaireFormTemplateId:
      options?.rejectQuestionnaireFormTemplateId ?? null,
    referbackCommentsRequired: !!options?.referbackCommentsRequired,
    referbackReinitiateFlow: options?.referbackReinitiateFlow ?? null,
  };
}

/**
 * Build the runtime approval rows for a form submission:
 * matched levels only; first pending, rest upcoming; last isFinalApprover.
 *
 * SLA: only the first pending row gets slaExceedsAt at instantiate — upcoming levels
 * receive SLA when they become pending (see client-api advance.level).
 */
export function buildApprovalPlan(
  input: BuildApprovalPlanInput,
): ApprovalPlanRow[] {
  let matched = matchWorkflowLevels(input.levels, input.fieldValues);
  if (!matched.length) return [];

  if (input.requestorManagers) {
    matched = filterSkippedReportingManagerLevels(
      matched,
      input.requestorManagers,
    ).included;
  }
  if (!matched.length) return [];

  const now = input.now ?? new Date();
  const lastIndex = matched.length - 1;

  return matched.map((level, index) => {
    const options = snapshotOptions(level.options);
    const isFirstPending = index === 0;
    return {
      workflowLevelId: level.id,
      /** Dense 1..N on this submission after match/skip — not setup slot. */
      levelOrder: index + 1,
      departmentId: resolveDepartmentId(level, input.departmentId),
      roleId: level.roleId ?? null,
      userId: null,
      /** Set only when a delegate performs an action — not at instantiate. */
      delegateUserId: null,
      isReportingManager: resolveIsReportingManager(level),
      approvalStatus: isFirstPending
        ? SUBMISSION_APPROVAL_STATUS.PENDING
        : SUBMISSION_APPROVAL_STATUS.UPCOMING,
      isFinalApprover: index === lastIndex,
      slaExceedsAt: isFirstPending
        ? computeSlaExceedsAt(level.options, now)
        : null,
      ...options,
    };
  });
}
