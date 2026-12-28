/**
 * Create role request.
 */
export interface CreateRoleDto {
  name: string;
  description?: string;
  status?: string;
  permissionIds?: string[];
}

/**
 * Update role request.
 */
export interface UpdateRoleDto {
  name?: string;
  description?: string;
  status?: string;
  permissionIds?: string[];
}

/**
 * Role list item response.
 */
export interface RoleResponseDto {
  id: string;
  name: string;
  code: string;
  description: string | null;
  status: 'active' | 'inactive';
  isSystem: boolean;
  permissionCount: number;
  createdAt: Date;
  updatedAt: Date;
  createdByName: string | null;
  updatedByName: string | null;
}

/**
 * Permission option embedded in role detail.
 */
export interface RolePermissionOptionDto {
  id: string;
  moduleId: string;
  moduleName: string;
  name: string;
  key: string;
}

/**
 * Role detail response.
 */
export interface RoleDetailResponseDto {
  id: string;
  name: string;
  code: string;
  description: string | null;
  status: 'active' | 'inactive';
  isSystem: boolean;
  permissionIds: string[];
  allPermissions: RolePermissionOptionDto[];
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Role mutation status.
 */
export interface RoleMutationStatusResponseDto {
  success: boolean;
  message: string;
}
