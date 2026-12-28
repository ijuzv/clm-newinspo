import {
  FORM_SUBMISSION_STATUS,
  GROUP_APPROVAL_RESOLUTION,
  SUBMISSION_APPROVAL_STATUS,
} from '@clm/workflow';
import {
  CONTRACT_DETAIL_TAB_TYPES,
  type ContractDetailTabType,
} from '../constants/tab-types.js';
import type { FormDetailActionsDto } from '../dto/index.js';
import {
  findPendingApprovalForActor,
  type ActorBucket,
  type ApprovalRowForAccess,
} from '../tab-access/tab-access.js';
import { findPendingApprovalForActorWithDelegation } from '../../delegation/delegation.access.js';
import type { DelegationContext } from '../../delegation/delegation.types.js';
import type { RequestorManagerIds } from '@clm/workflow';
import { isCounterpartySignTypeOffline } from '../../common/counterparty-sign.constants.js';
import type { EsignStuckSnapshot } from '../../form-actions/esign-recovery/stuck-esign.js';
import { computeEsignRecoveryFlags } from '../../form-actions/esign-recovery/stuck-esign.js';

export type PendingApprovalOptions = ApprovalRowForAccess & {
  levelOrder: number | null;
  delegationEnabled?: boolean;
  submissionId?: string;
  workflowLevelId?: string;
  /** Template workflowLevels.levelOrder (setup slot). */
  setupLevelOrder: number | null;
  esignEnabled: boolean;
  witnessEsignEnabled: boolean;
  approveCommentsRequired: boolean;
  approveQuestionairePopup: boolean;
  approveQuestionnaireFormTemplateId: string | null;
  rejectCommentsRequired: boolean;
  rejectQuestionnairePopup: boolean;
  rejectQuestionnaireFormTemplateId: string | null;
  referbackCommentsRequired: boolean;
  groupApprovalResolution: string | null;
  esignInitiatedAt: Date | null;
  esignCompletedAt: Date | null;
  envelopeId: string | null;
};

function disabledActions(
  patch?: Partial<FormDetailActionsDto>,
): FormDetailActionsDto {
  return {
    isApprover: false,
    isRejection: false,
    isReferBack: false,
    isEsignRequired: false,
    isWitnessRequired: false,
    isApproveComments: false,
    isApproveQuestionnaire: false,
    approveQuestionnaireId: null,
    isRejectComments: false,
    isRejectQuestionnaire: false,
    rejectQuestionnaireId: null,
    isReferBackComments: false,
    isEdit: false,
    isResendEsign: false,
    isRestartWorkflow: false,
    isCompleteStep: false,
    currentApprovalId: null,
    currentLevelOrder: null,
    currentSetupLevelOrder: null,
    groupApprovalResolution: null,
    msaDocument: false,
    msaUpload: false,
    counterPartyRetrigger: false,
    ...patch,
  };
}

function normalizeGroup(
  value: string | null,
): FormDetailActionsDto['groupApprovalResolution'] {
  if (
    value === GROUP_APPROVAL_RESOLUTION.ANYONE ||
    value === GROUP_APPROVAL_RESOLUTION.EVERYONE ||
    value === GROUP_APPROVAL_RESOLUTION.MAJORITY
  ) {
    return value;
  }
  return null;
}

/** Build UI action flags from tab + current pending approval snapshot. */
export function buildDetailActions(input: {
  tabType: ContractDetailTabType;
  formStatus: string;
  actor: ActorBucket;
  approvals: PendingApprovalOptions[];
  requestorManagers?: RequestorManagerIds | null;
  /** Everyone/majority: actor already voted or started e-sign on the pending level. */
  actorAlreadyVotedOnPendingLevel?: boolean;
  /** Group + e-sign: another voter is mid-sign — block all actions for peers. */
  groupPeerEsignInProgress?: boolean;
  /** When delegation enabled — shared canAct from resolveDelegationAccess. */
  delegationCanActOverride?: boolean;
  ctxByApprovalId?: Map<string, DelegationContext>;
  /** MSA upload or generated attachment — drives Download contract on My Request. */
  msaAttachmentId?: string | null;
  msaGeneratedAttachmentId?: string | null;
  counterPartySignRequired?: boolean;
  counterpartySignType?: string | null;
  /** True when MY_REQUEST requestor may retrigger online counterparty. */
  counterPartyRetrigger?: boolean;
  esignStuckSnapshot?: EsignStuckSnapshot;
  /** Admin or delegate-for-admin (both out of bucket) may complete step. */
  completeStepAllowed?: boolean;
}): FormDetailActionsDto {
  const {
    tabType,
    formStatus,
    actor,
    approvals,
    requestorManagers,
    actorAlreadyVotedOnPendingLevel = false,
    groupPeerEsignInProgress = false,
    delegationCanActOverride,
    ctxByApprovalId,
    msaAttachmentId = null,
    msaGeneratedAttachmentId = null,
    counterPartySignRequired = false,
    counterpartySignType = null,
    counterPartyRetrigger = false,
  } = input;

  const completeStepAllowed = input.completeStepAllowed ?? actor.isAdmin;

  if (tabType === CONTRACT_DETAIL_TAB_TYPES.MY_REQUEST) {
    return disabledActions({
      isEdit: formStatus === FORM_SUBMISSION_STATUS.REFERBACK,
      msaDocument: Boolean(msaGeneratedAttachmentId ?? msaAttachmentId),
      msaUpload:
        formStatus === FORM_SUBMISSION_STATUS.COMPLETED &&
        counterPartySignRequired &&
        isCounterpartySignTypeOffline(counterpartySignType ?? ''),
      counterPartyRetrigger,
    });
  }

  if (tabType === CONTRACT_DETAIL_TAB_TYPES.REPOSITORY) {
    return disabledActions({
      msaDocument: Boolean(msaGeneratedAttachmentId ?? msaAttachmentId),
    });
  }

  if (
    tabType === CONTRACT_DETAIL_TAB_TYPES.TEAM_APPROVALS ||
    tabType === CONTRACT_DETAIL_TAB_TYPES.MY_APPROVED_LIST
  ) {
    return disabledActions();
  }

  if (tabType === CONTRACT_DETAIL_TAB_TYPES.ESIGN_APPROVALS) {
    const recovery = computeEsignRecoveryFlags({
      tabIsEsign: true,
      snapshot: input.esignStuckSnapshot ?? { stuck: false, rows: [] },
      actorProfileId: actor.profileId,
      isAdmin: actor.isAdmin,
    });
    return disabledActions({
      isResendEsign: recovery.isResendEsign,
      isRestartWorkflow: recovery.isRestartWorkflow,
      ...completeStepFlags(completeStepAllowed, formStatus, approvals),
    });
  }

  // MY_APPROVALS — only while the form is still in the approval queue
  if (formStatus !== FORM_SUBMISSION_STATUS.PENDING) {
    if (
      formStatus === FORM_SUBMISSION_STATUS.ESIGN_INITIATED &&
      completeStepAllowed
    ) {
      return disabledActions(
        completeStepFlags(true, formStatus, approvals),
      );
    }
    return disabledActions();
  }

  // MY_APPROVALS — actions from pending approval snapshot
  let pending = ctxByApprovalId
    ? (findPendingApprovalForActorWithDelegation(
        approvals,
        actor,
        requestorManagers,
        ctxByApprovalId,
      ) as PendingApprovalOptions | undefined)
    : (findPendingApprovalForActor(
        approvals,
        actor,
        requestorManagers,
      ) as PendingApprovalOptions | undefined);

  const inBucket = pending != null;

  // Admin / delegate-for-admin: resolve current pending level for completeStep
  // even when not in the approver bucket (approve/reject/referBack gated by inBucket).
  if (!pending && completeStepAllowed) {
    pending = findCurrentPendingApproval(approvals);
  }

  if (!pending) {
    return disabledActions();
  }

  const groupResolution = normalizeGroup(pending.groupApprovalResolution);
  const canAct =
    inBucket &&
    (delegationCanActOverride !== undefined
      ? delegationCanActOverride
      : !actorAlreadyVotedOnPendingLevel && !groupPeerEsignInProgress);
  const approveQ = canAct && !!pending.approveQuestionairePopup;
  const rejectQ = canAct && !!pending.rejectQuestionnairePopup;

  return {
    isApprover: canAct,
    isRejection: canAct,
    isReferBack: canAct,
    isEsignRequired: canAct && !!pending.esignEnabled,
    isWitnessRequired: canAct && !!pending.witnessEsignEnabled,
    isApproveComments: canAct && !!pending.approveCommentsRequired,
    isApproveQuestionnaire: approveQ,
    approveQuestionnaireId: approveQ
      ? (pending.approveQuestionnaireFormTemplateId ?? null)
      : null,
    isRejectComments: canAct && !!pending.rejectCommentsRequired,
    isRejectQuestionnaire: rejectQ,
    rejectQuestionnaireId: rejectQ
      ? (pending.rejectQuestionnaireFormTemplateId ?? null)
      : null,
    isReferBackComments: canAct && !!pending.referbackCommentsRequired,
    isEdit: false,
    isResendEsign: false,
    isRestartWorkflow: false,
    isCompleteStep: completeStepAllowed,
    currentApprovalId: pending.id,
    currentLevelOrder: pending.levelOrder,
    currentSetupLevelOrder: pending.setupLevelOrder,
    groupApprovalResolution: groupResolution,
    msaDocument: false,
    msaUpload: false,
    counterPartyRetrigger: false,
  };
}

/** Lowest levelOrder row with status pending (current workflow step). */
function findCurrentPendingApproval(
  approvals: PendingApprovalOptions[],
): PendingApprovalOptions | undefined {
  return approvals
    .filter((r) => r.approvalStatus === SUBMISSION_APPROVAL_STATUS.PENDING)
    .sort((a, b) => (a.levelOrder ?? 0) - (b.levelOrder ?? 0))[0];
}

const COMPLETE_STEP_FORM_STATUSES = new Set<string>([
  FORM_SUBMISSION_STATUS.PENDING,
  FORM_SUBMISSION_STATUS.ESIGN_INITIATED,
]);

const COMPLETE_STEP_LEVEL_STATUSES = new Set<string>([
  SUBMISSION_APPROVAL_STATUS.PENDING,
  SUBMISSION_APPROVAL_STATUS.ESIGN_INITIATED,
]);

/** Lowest live level (pending or esign-initiated) — admin completeStep target. */
function findCurrentCompletableLevel(
  approvals: PendingApprovalOptions[],
): PendingApprovalOptions | undefined {
  return approvals
    .filter((r) => COMPLETE_STEP_LEVEL_STATUSES.has(r.approvalStatus))
    .sort((a, b) => (a.levelOrder ?? 0) - (b.levelOrder ?? 0))[0];
}

function completeStepFlags(
  isAdmin: boolean,
  formStatus: string,
  approvals: PendingApprovalOptions[],
): Partial<FormDetailActionsDto> {
  if (!isAdmin || !COMPLETE_STEP_FORM_STATUSES.has(formStatus)) {
    return { isCompleteStep: false };
  }
  const current = findCurrentCompletableLevel(approvals);
  if (!current) return { isCompleteStep: false };
  return {
    isCompleteStep: true,
    currentApprovalId: current.id,
    currentLevelOrder: current.levelOrder,
    currentSetupLevelOrder: current.setupLevelOrder,
    groupApprovalResolution: normalizeGroup(current.groupApprovalResolution),
  };
}

export function mapWorkflowLevelStatus(approvalStatus: string): string {
  if (approvalStatus === SUBMISSION_APPROVAL_STATUS.REJECT) return 'rejected';
  return approvalStatus;
}
