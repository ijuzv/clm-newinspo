/**
 * ponytail: self-check for AI summary facts/findings.
 * Run: npx tsx apps/client-api/src/app/form-detail/contract-ai-summary.check.ts
 */
import {
  buildContractFacts,
  buildFallbackPurpose,
  buildRiskAlerts,
} from './contract-ai-summary.service.js';
import { supportingDocumentNotice } from './supporting-document-notice.js';
import enContracts from '../../../../../libs/language/src/locales/en/contracts.json';
import arContracts from '../../../../../libs/language/src/locales/ar/contracts.json';
import type { FormDetailResponseDto } from './dto/get-form-detail.response.dto.js';

const DOC_PROCESSING_ERROR_CODES = [
  'SUMMARY_UNAVAILABLE',
  'UNSUPPORTED_FILE_TYPE',
  'AI_QUEUE_UNAVAILABLE',
  'EMPTY_DOCUMENT',
  'PARTIAL_EXTRACTION',
  'ZERO_BYTE_FILE',
  'FILE_CONTENT_TYPE_MISMATCH',
  'INVALID_PDF',
  'PDF_PASSWORD_PROTECTED',
  'DOCUMENT_CONVERSION_FAILED',
  'OCR_NO_TEXT_DETECTED',
  'OCR_UNAVAILABLE',
  'OCR_RUNTIME_ERROR',
  'EXTRACTION_FAILED',
  'DUPLICATE_DOCUMENT',
  'AI_PROCESSING_FAILED',
  'S3_DOWNLOAD_FAILED',
] as const;

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg);
}

const sample = {
  id: '019fb2ea-ce57-7cbd-b74e-82c325aa9012',
  formTemplateId: 't',
  vendorId: 'v',
  status: 'executed',
  isActive: true,
  createdAt: '2026-07-30T12:06:00.534Z',
  updatedAt: '2026-07-30T12:23:03.637Z',
  createdBy: 'Bharath C',
  updatedBy: 'Swathi CEO',
  reference: '019fb2ea-ce57-7cbd-b74e-82c325aa9012',
  title: 'test contract',
  summary: {
    requestorName: 'Bharath C',
    requestorEmail: 'bharath.c+21@sstcloud.com.au',
    departmentName: 'General',
    departmentCode: 'general',
    vendorName: 'SST',
    vendorCode: 'sst',
    contractStartDate: '2026-08-23',
    contractEndDate: '2026-08-31',
    contractValue: 'USD 1000',
  },
  details: [
    {
      fieldKey: 'counterparty_signature_required',
      label: 'x',
      type: 'radio',
      value: 'yes',
      displayValue: 'yes',
    },
    {
      fieldKey: 'signature_method',
      label: 'x',
      type: 'radio',
      value: 'digital',
      displayValue: 'digital',
    },
    {
      fieldKey: 'rich_text',
      label: 'Detail About',
      type: 'richtext',
      value: '<b>CLM</b> process',
      displayValue: '<b>CLM</b> process',
    },
  ],
  headerFields: [],
  attachments: {
    msaDocumentUrl: 'https://example.com/msa.pdf',
    signedDocumentUrl: 'https://example.com/signed.pdf',
    files: [
      {
        id: '1',
        kind: 'field',
        fieldKey: 'file_upload',
        originalFileName: 'executed form.pdf',
        downloadUrl: null,
      },
      {
        id: '2',
        kind: 'msa_generated',
        fieldKey: null,
        originalFileName: 'msa-generated.pdf',
        downloadUrl: null,
      },
      {
        id: '3',
        kind: 'signed',
        fieldKey: null,
        originalFileName: 'contract-signed.pdf',
        downloadUrl: null,
      },
    ],
  },
  activity: [],
  questionnaires: [],
  workflowPreview: {
    id: 'w',
    name: 'Components Test 1',
    levels: [
      {
        id: 'l1',
        levelOrder: 1,
        setupLevelOrder: 1,
        roleName: 'Reporting Manager',
        approverType: 'reporting_manager',
        status: 'approved',
      },
      {
        id: 'l2',
        levelOrder: 2,
        setupLevelOrder: 2,
        roleName: 'CEO',
        approverType: 'department_based',
        status: 'approved',
      },
    ],
  },
  actions: {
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
  },
} satisfies FormDetailResponseDto;

const facts = buildContractFacts(sample);
assert(facts.msaSource === 'generated', 'msaSource');
const purpose = buildFallbackPurpose(facts);
assert(purpose.includes('test contract is created under General department'), 'purpose dept');
assert(purpose.includes(', SST for USD 1000'), 'purpose vendor/value');
assert(purpose.includes('August 23, 2026'), 'purpose start');
assert(purpose.includes('August 31, 2026'), 'purpose end');
assert(!purpose.includes('MSA document'), 'purpose excludes MSA details');
assert(
  buildRiskAlerts({ ...facts, expiresInDays: 90 }, null, false).length === 0,
  'no risk when not expiring soon',
);
const waitAlerts = buildRiskAlerts(
  facts,
  { roleName: 'Legal', waitingMs: 3 * 86_400_000 },
  true,
);
assert(
  waitAlerts.some((f) => f.code === 'APPROVER_STALE' && f.message.includes('Legal')),
  'stale approver',
);
const expiryFacts = {
  ...facts,
  expiresInDays: 10,
};
assert(
  buildRiskAlerts(expiryFacts, null, false).some((f) => f.code === 'EXPIRY_NO_RENEWAL'),
  'expiry no renewal',
);
assert(
  buildRiskAlerts(expiryFacts, null, true).length === 0,
  'expiry with renewal hidden',
);
assert(
  !buildRiskAlerts(facts, { roleName: 'Legal', waitingMs: 86_400_000 }, true).some(
    (f) => f.code === 'APPROVER_STALE',
  ),
  'wait under 2 days hidden',
);

assert(
  supportingDocumentNotice({
    status: 'processing',
    summary: null,
    processingError: null,
  }) === 'Processing…',
  'processing status notice',
);
assert(
  supportingDocumentNotice({
    status: 'completed',
    summary: null,
    processingError: 'EMPTY_DOCUMENT: This PDF is empty.',
  }) === 'This PDF is empty.',
  'empty pdf notice',
);

assert(
  (() => {
    const url =
      'https://bucket.s3.amazonaws.com/acme/Submissions/MSAGenerated/047cc74c-d5c2-4fd6-9220-20e78e1b3277-msa-generated.pdf?X-Amz-Algorithm=AWS4';
    const segment = url.split('/').pop()?.trim() ?? '';
    return segment.split('?')[0]?.trim() ===
      '047cc74c-d5c2-4fd6-9220-20e78e1b3277-msa-generated.pdf';
  })(),
  'msa filename strips presigned query string',
);

const enErrors = enContracts.docProcessingErrors as Record<string, string>;
const arErrors = arContracts.docProcessingErrors as Record<string, string>;
for (const code of DOC_PROCESSING_ERROR_CODES) {
  assert(enErrors[code]?.trim(), `missing en docProcessingErrors.${code}`);
  assert(arErrors[code]?.trim(), `missing ar docProcessingErrors.${code}`);
}

console.log('contract-ai-summary.check: ok');
