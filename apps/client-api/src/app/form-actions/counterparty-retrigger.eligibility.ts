import { FORM_SUBMISSION_STATUS } from '@clm/workflow';
import { isCounterpartySignTypeOnline } from '../common/counterparty-sign.constants.js';

/** Mirrors OverallStatus from @clm/docuseal (avoid Nest import in self-checks). */
const OVERALL_IN_PROGRESS = 'InProgress';
const OVERALL_DECLINED = 'Declined';

export type CounterpartyRetriggerFinalLite = {
  requested: boolean;
  mode: string;
} | null;

/** Parse finalCountersignature JSON for eligibility checks only. */
export function parseFinalLite(raw: unknown): CounterpartyRetriggerFinalLite {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  return {
    requested: o.requested === true,
    mode: typeof o.mode === 'string' ? o.mode : '',
  };
}

/** Requestor + completed form + online CP run still in progress or declined. */
export function isCounterpartyRetriggerEligible(input: {
  actorProfileId: string;
  formCreatedBy: string | null;
  formStatus: string;
  counterPartySignRequired: boolean;
  counterpartySignType: string | null | undefined;
  counterpartySignStatus: string | null | undefined;
  signatureOverallStatus: string | null | undefined;
  final: CounterpartyRetriggerFinalLite;
}): boolean {
  if (input.formCreatedBy !== input.actorProfileId) return false;
  if (input.formStatus !== FORM_SUBMISSION_STATUS.COMPLETED) return false;
  if (!input.counterPartySignRequired) return false;
  if (!isCounterpartySignTypeOnline(input.counterpartySignType ?? '')) {
    return false;
  }
  if ((input.counterpartySignStatus ?? '').trim() === 'completed') return false;
  if (!input.final?.requested || input.final.mode !== 'automatic') return false;
  const overall = input.signatureOverallStatus ?? '';
  return overall === OVERALL_IN_PROGRESS || overall === OVERALL_DECLINED;
}
