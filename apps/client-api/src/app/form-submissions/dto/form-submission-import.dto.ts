export type ImportContractSheetRowDto = {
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
  /** `completed` (default) or `executed`. Executed promotes into the repository. */
  targetStatus?: string;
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
};

export type ImportContractsDto = {
  formTemplateId: string;
  items: ImportContractSheetRowDto[];
};

export type ImportContractRowResultDto = {
  row: number;
  errors: string[];
};

export type ImportContractsValidateResponseDto = {
  valid: boolean;
  errorCount: number;
  rows: ImportContractRowResultDto[];
};

export type ImportContractsResultDto = {
  success: boolean;
  created: number;
  valid: boolean;
  errorCount: number;
  rows: ImportContractRowResultDto[];
  message?: string;
};
