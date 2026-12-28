import { Prisma } from '@clm/client-database';

/** Live e-sign / envelope fields cleared on restart (history tables unchanged). */
export function approvalEsignClearData() {
  return {
    esignInitiatedAt: null,
    esignCompletedAt: null,
    witnessName: null,
    witnessEmail: null,
    witnessSignInitiatedAt: null,
    witnessSignCompletedAt: null,
    envelopeId: null,
    envelopeStatus: null,
    envelopsummary: Prisma.DbNull,
    esignDocumentUrl: null,
  };
}

export const FORM_ESIGN_CLEAR_ON_RESTART = {
  signedAttachmentId: null,
  envelopeId: null,
  counterpartySignInitiatedAt: null,
  counterpartySignCompletedAt: null,
  counterpartySignStatus: null,
} as const;
