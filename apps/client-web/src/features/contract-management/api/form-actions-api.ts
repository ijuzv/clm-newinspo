import { clientFetch } from '../../../lib/query.js';
import type { ApprovalAction } from '../components/approval-action-modal.js';

export type FormActionApiType =
  | 'approve'
  | 'reject'
  | 'referBack'
  | 'completeStep';

export type QuestionnaireAnswerBody = {
  formTemplateId: string;
  fieldId: string;
  value: unknown;
  optionValueRef?: string | null;
};

export type PerformFormActionBody = {
  action: FormActionApiType;
  formId: string;
  comments?: string | null;
  witnessName?: string | null;
  witnessEmail?: string | null;
  questionnaire?: QuestionnaireAnswerBody[];
};

export type PerformFormActionResult = {
  ok: true;
  action: FormActionApiType;
  formId: string;
  formStatus: string;
  currentApprovalId: string;
  levelStatus: string;
  levelCompleted: boolean;
  message: string;
  subsetId?: string | null;
  signUrl?: string | null;
};

export type FormActionSimpleResult = {
  ok: true;
  message: string;
};

export function toFormActionApiType(action: ApprovalAction): FormActionApiType {
  if (action === 'refer_back') return 'referBack';
  if (action === 'reject') return 'reject';
  return 'approve';
}

export const formActionsApi = {
  perform: (body: PerformFormActionBody) =>
    clientFetch<PerformFormActionResult>('/form-actions', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  resendEsign: (formId: string) =>
    clientFetch<{ ok: true; formId: string; message: string }>(
      '/form-actions/resend-esign',
      {
        method: 'POST',
        body: JSON.stringify({ formId }),
      },
    ),

  restartWorkflow: (formId: string) =>
    clientFetch<{
      ok: true;
      formId: string;
      message: string;
      formStatus?: string;
    }>('/form-actions/restart-workflow', {
      method: 'POST',
      body: JSON.stringify({ formId }),
    }),

  retriggerCounterpartySign: (formId: string) =>
    clientFetch<{ ok: true; formId: string; message: string }>(
      '/form-actions/retrigger-counterparty-sign',
      {
        method: 'POST',
        body: JSON.stringify({ formId }),
      },
    ),
};
