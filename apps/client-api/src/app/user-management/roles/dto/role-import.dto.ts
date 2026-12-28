/**
 * Request/response shapes for role bulk import.
 */

import type { RolePermissionPresetCode } from '../role-permission-presets.js';

export interface ImportRoleItemDto {
  name: string;
  description?: string;
  /** Preset code or display name (requestor, Approver, …). */
  permissionPreset: string;
}

export interface ImportRolesDto {
  items: ImportRoleItemDto[];
}

export interface ImportRoleRowResultDto {
  row: number;
  name: string;
  description?: string;
  permissionPreset: string;
  permissionPresetCode: RolePermissionPresetCode | '';
  code: string;
  errors: string[];
}

export interface ImportRolesValidateResponseDto {
  valid: boolean;
  errorCount: number;
  rows: ImportRoleRowResultDto[];
}

export interface ImportRolesResultDto {
  success: boolean;
  created: number;
  valid: boolean;
  errorCount: number;
  rows: ImportRoleRowResultDto[];
  message?: string;
}
