/**
 * Module list request filters.
 */
export interface ModuleListRequestDto {
  page?: string;
  pageSize?: string;
  search?: string;
  sortBy?: string;
  sortOrder?: string;
  status?: string;
  featureId?: string;
}

/**
 * Module response shape.
 */
export interface ModuleResponseDto {
  id: string;
  featureId: string | null;
  featureName: string | null;
  name: string;
  code: string;
  description: string | null;
  status: 'active' | 'inactive';
  order: number;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Request payload for creating a module.
 */
export interface CreateModuleDto {
  name: string;
  code: string;
  featureId?: string | null;
  description?: string;
  status?: string;
}

/**
 * Request payload for updating a module.
 */
export interface UpdateModuleDto {
  name?: string;
  code?: string;
  featureId?: string | null;
  description?: string;
  status?: string;
}

/**
 * Module mutation status response.
 */
export interface ModuleMutationStatusResponseDto {
  success: boolean;
  message: string;
}
