import { clientFetch } from '../../../lib/query.js';

export type ContractSignatureApiRow = {
  id: string;
  workflowRunId: string;
  contractSubmissionId: string | null;
  envelopeId: string | null;
  overallStatus: string;
};

export const esignApi = {
  getRunState: (contractSubmissionId: string) =>
    clientFetch<ContractSignatureApiRow>(
      `/esign/by-run/${encodeURIComponent(contractSubmissionId)}`,
    ),

  resendCurrentSigner: (contractSubmissionId: string) =>
    clientFetch<{ ok: boolean }>(
      `/esign/by-run/${encodeURIComponent(contractSubmissionId)}/resend-current-signer`,
      { method: 'POST', body: JSON.stringify({}) },
    ),

  restart: (workflowRunId: string) =>
    clientFetch<ContractSignatureApiRow>('/esign/restart', {
      method: 'POST',
      body: JSON.stringify({ workflowRunId }),
    }),
};
