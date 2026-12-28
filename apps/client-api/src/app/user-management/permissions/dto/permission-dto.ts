/**
 * Permission list request filters.
 */
export interface PermissionListRequestDto {
  page?: string;
  pageSize?: string;
  search?: string;
  sortBy?: string;
  sortOrder?: string;
  status?: string;
  moduleId?: string;
}

/**
 * Permission response shape.
 */
export interface PermissionResponseDto {
  id: string;
  moduleId: string;
  moduleName: string;
  name: string;
  key: string;
  description: string | null;
  status: 'active' | 'inactive';
  order: number;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Active permission option for role forms.
 */
export interface ActivePermissionResponseDto {
  id: string;
  moduleId: string;
  name: string;
  code: string;
  module: { id: string; name: string; code: string };
}

/**
 * Create permission request.
 */
export interface CreatePermissionDto {
  name: string;
  moduleId: string;
  type: 'page' | 'tab';
  description?: string;
  status?: string;
}

/**
 * Update permission request.
 */
export interface UpdatePermissionDto {
  name?: string;
  moduleId?: string;
  description?: string;
  status?: string;
}

/**
 * Permission mutation status.
 */
export interface PermissionMutationStatusResponseDto {
  success: boolean;
  message: string;
}
