/**
 * Request/response shapes for user bulk import.
 */

export interface ImportUserSheetRowDto {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  employeeId?: string;
  departmentCode: string;
  /** Up to 5 role codes from Role 1…Role 5 columns. */
  roleCodes: string[];
  /** Manager unique key = email (optional). */
  primaryManagerEmail?: string;
  secondaryManagerEmail?: string;
}

export interface ImportUsersDto {
  items: ImportUserSheetRowDto[];
}

export interface ImportUserRowResultDto {
  row: number;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  employeeId?: string;
  departmentCode: string;
  roleCodes: string[];
  primaryManagerEmail?: string;
  secondaryManagerEmail?: string;
  errors: string[];
}

export interface ImportUsersValidateResponseDto {
  valid: boolean;
  errorCount: number;
  rows: ImportUserRowResultDto[];
}

export interface ImportUsersResultDto {
  success: boolean;
  created: number;
  valid: boolean;
  errorCount: number;
  rows: ImportUserRowResultDto[];
  message?: string;
}
