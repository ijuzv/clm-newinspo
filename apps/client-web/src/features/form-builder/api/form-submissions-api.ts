import { clientFetch } from '../../../lib/query.js';

export type SaveFormSubmissionAttachment = {
  fileKey: string;
  kind: string;
  fieldKey?: string;
  originalFileName?: string;
  contentType?: string;
  sizeBytes?: number;
};

export type SaveFormSubmissionBody = {
  formTemplateId: string;
  payload: Record<string, unknown>;
  vendorCode?: string;
  departmentCode?: string;
  /** Files already uploaded via `/form-submissions/presign-upload`. */
  attachments?: SaveFormSubmissionAttachment[];
  requestorName?: string;
  requestorEmail?: string;
  /** Lifted from `contract_name` field — max 100 chars. */
  contractName?: string;
  contractStartDate?: string;
  contractEndDate?: string;
  contractValue?: { amount?: string | number; currency?: string };
  msaDocumentsNeeded?: 'yes' | 'no';
  msaDocument?: Array<{
    path?: string;
    name?: string;
    size?: number;
    type?: string;
  }>;
  signatureFormat?: 'digital' | 'manual';
  primaryName?: string;
  primaryEmail?: string;
  secondaryName?: string;
  secondaryEmail?: string;
  /** Existing `contractDetails.id` when this submission renews a live contract. */
  parentContractId?: string;
  /** Awarded RFP link (immutable after create). */
  rfpSubmissionId?: string;
};

export type RfpContractLookup = {
  id: string;
  code: string;
  name: string;
};

export type RfpContractContext = {
  rfpSubmissionId: string;
  rfpNumber: string | null;
  rfpName: string | null;
  department: RfpContractLookup;
  vendor: RfpContractLookup;
  budgetValue: { amount: string; currency: string };
  awardedProposalId: string;
  existingContractSubmissionId?: string | null;
};

export type SaveFormSubmissionResult = {
  id: string;
  formTemplateId: string;
  vendorId: string;
  status: string;
  message: string;
};

/** GET /form-submissions/:id — matches GetFormSubmissionResponseDto. */
export type GetFormSubmissionResult = {
  id: string;
  formTemplateId: string;
  vendorId: string;
  status: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  createdBy?: string | null;
  updatedBy?: string | null;
  vendorCode?: string | null;
  departmentCode?: string | null;
  requestorName?: string | null;
  requestorEmail?: string | null;
  contractName?: string | null;
  contractStartDate?: string | null;
  contractEndDate?: string | null;
  budgetCurrency?: string | null;
  budgetValue?: string | null;
  msaDocumentGenerated: boolean;
  msadocumentUrl?: string | null;
  counterPartySignRequired: boolean;
  counterpartySignType?: string | null;
  primaryCounterPartyName?: string | null;
  primaryCounterPartyEmail?: string | null;
  secondaryCounterPartyName?: string | null;
  secondaryCounterPartyEmail?: string | null;
  rfpSubmissionId?: string | null;
  /** Reassembled payload for form edit UI (keyed by field id / fieldKey). */
  payload: Record<string, unknown>;
  attachments?: Array<{
    id: string;
    kind: string;
    fieldKey?: string | null;
    fileKey: string;
    originalFileName?: string | null;
    fileType?: string | null;
    sizeInBytes?: number | null;
    downloadUrl?: string | null;
  }>;
};

/** API `tabType` = userAccess.components.code (same as `/form-detail`). */
export type FormSubmissionListTabType =
  | 'view_contract_my_request_tab'
  | 'view_contract_team_request_tab'
  | 'view_contract_approve_list_tab'
  | 'view_contract_approved_list_tab'
  | 'view_contract_esign_initiated_tab';

export type ListFormSubmissionFormField = {
  fieldName: string | null;
  fieldValue: string | null;
};

export type ListFormSubmissionItem = {
  submissionId: string;
  /** Human-readable code; prefer over submissionId in list UI. */
  formSubmissionsCode?: string | null;
  /** User-entered contract name from form submissions. */
  contractName?: string | null;
  formTemplateId: string;
  formTemplateTitle: string | null;
  formTemplateCode: string | null;
  formTemplateVersion: number | null;
  formTypeId: string | null;
  formTypeName: string | null;
  formTypeCode: string | null;
  submissionStatus: string;
  vendorId: string | null;
  vendorName: string | null;
  vendorCode: string | null;
  departmentId: string | null;
  departmentName: string | null;
  departmentCode: string | null;
  formSubmittedBy: string | null;
  formSubmittedByEmail: string | null;
  formSubmittedAt: string | null;
  contractStartDate: string | null;
  contractEndDate: string | null;
  budgetCurrency: string | null;
  budgetValue: string | null;
  fieldCount: number;
  formTemplateFieldCount: number;
  formFields: ListFormSubmissionFormField[];
  roleName?: string | null;
};

export type ListFormSubmissionsResult = {
  items: ListFormSubmissionItem[];
  total: number;
  limit: number;
  offset: number;
};

export type ImportContractsBody = {
  formTemplateId: string;
  items: Array<{
    payload: Record<string, unknown>;
    vendorCode: string;
    departmentCode?: string;
    requestorUserId?: string;
    requestorName?: string;
    requestorEmail?: string;
    contractStartDate?: string;
    contractEndDate?: string;
    contractValue?: { amount?: string | number; currency?: string };
    msaDocumentsNeeded?: 'yes' | 'no';
    targetStatus?: 'completed' | 'executed' | string;
    msaDocument?: Array<{
      path?: string;
      name?: string;
      size?: number;
      type?: string;
    }>;
    attachments?: Array<{
      fileKey: string;
      kind?: string;
      fieldKey?: string;
      originalFileName?: string;
      contentType?: string;
      sizeBytes?: number;
    }>;
  }>;
};

export type ImportContractsValidateResult = {
  valid: boolean;
  errorCount: number;
  rows: Array<{ row: number; errors: string[] }>;
};

export type ImportContractsResult = ImportContractsValidateResult & {
  success: boolean;
  created: number;
  message?: string;
};

export type ListFormSubmissionsParams = {
  tabType: FormSubmissionListTabType;
  formTemplateId?: string;
  formTemplateVersion?: number;
  contractStartDate?: string;
  contractEndDate?: string;
  budgetCurrency?: string;
  budgetValue?: string | number;
  budgetMin?: string | number;
  budgetMax?: string | number;
  organisationName?: string;
  departmentName?: string;
  limit?: number;
  /** 1-based start row (1, 11, 21, …). */
  offset?: number;
};

export const formSubmissionsApi = {
  list: (params: ListFormSubmissionsParams) => {
    const qs = new URLSearchParams();
    qs.set('tabType', params.tabType);
    if (params.formTemplateId) qs.set('formTemplateId', params.formTemplateId);
    if (params.formTemplateVersion != null) {
      qs.set('formTemplateVersion', String(params.formTemplateVersion));
    }
    if (params.contractStartDate) {
      qs.set('contractStartDate', params.contractStartDate);
    }
    if (params.contractEndDate) qs.set('contractEndDate', params.contractEndDate);
    if (params.budgetCurrency) qs.set('budgetCurrency', params.budgetCurrency);
    if (params.budgetValue != null) {
      qs.set('budgetValue', String(params.budgetValue));
    }
    if (params.budgetMin != null && params.budgetMin !== '') {
      qs.set('budgetMin', String(params.budgetMin));
    }
    if (params.budgetMax != null && params.budgetMax !== '') {
      qs.set('budgetMax', String(params.budgetMax));
    }
    if (params.organisationName) {
      qs.set('organisationName', params.organisationName);
    }
    if (params.departmentName) qs.set('departmentName', params.departmentName);
    if (params.limit != null) qs.set('limit', String(params.limit));
    if (params.offset != null) qs.set('offset', String(params.offset));
    return clientFetch<ListFormSubmissionsResult>(
      `/form-submissions?${qs.toString()}`,
    );
  },

  getById: (id: string) =>
    clientFetch<GetFormSubmissionResult>(`/form-submissions/${id}`),

  createDraft: (body: SaveFormSubmissionBody) =>
    clientFetch<SaveFormSubmissionResult>('/form-submissions/draft', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  updateDraft: (id: string, body: SaveFormSubmissionBody) =>
    clientFetch<SaveFormSubmissionResult>(`/form-submissions/${id}/draft`, {
      method: 'PUT',
      body: JSON.stringify(body),
    }),

  /** Referback resubmit — PUT `/form-submissions/:id`. */
  updateReferback: (id: string, body: SaveFormSubmissionBody) =>
    clientFetch<SaveFormSubmissionResult>(`/form-submissions/${id}`, {
      method: 'PUT',
      body: JSON.stringify(body),
    }),

  submit: (body: SaveFormSubmissionBody) =>
    clientFetch<SaveFormSubmissionResult>('/form-submissions', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  getRfpContractContext: (rfpId: string) =>
    clientFetch<RfpContractContext>(`/form-submissions/rfp/${rfpId}/context`),

  submitDraft: (id: string, body: SaveFormSubmissionBody) =>
    clientFetch<SaveFormSubmissionResult>(`/form-submissions/${id}/submit`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  submitAmend: (id: string, body: SaveFormSubmissionBody) =>
    clientFetch<SaveFormSubmissionResult>(
      `/form-submissions/${id}/amend-submit`,
      {
        method: 'POST',
        body: JSON.stringify(body),
      },
    ),

  importValidate: (body: ImportContractsBody) =>
    clientFetch<ImportContractsValidateResult>(
      '/form-submissions/import/validate',
      {
        method: 'POST',
        body: JSON.stringify(body),
      },
    ),

  importContracts: (body: ImportContractsBody) =>
    clientFetch<ImportContractsResult>('/form-submissions/import', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
};
