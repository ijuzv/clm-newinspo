/**
 * Request/response shapes for department bulk import.
 */

export interface ImportDepartmentItemDto {
  name: string;
  description?: string;
}

export interface ImportDepartmentsDto {
  items: ImportDepartmentItemDto[];
}

export interface ImportDepartmentRowResultDto {
  row: number;
  name: string;
  description?: string;
  code: string;
  errors: string[];
}

export interface ImportDepartmentsValidateResponseDto {
  valid: boolean;
  errorCount: number;
  rows: ImportDepartmentRowResultDto[];
}

export interface ImportDepartmentsResultDto {
  success: boolean;
  created: number;
  valid: boolean;
  errorCount: number;
  rows: ImportDepartmentRowResultDto[];
  message?: string;
}
