/**
 * Request payload for creating a feature.
 */
export interface CreateFeatureDto {
  name: string;
  description?: string;
  status?: string;
}

/**
 * Request payload for updating a feature.
 */
export interface UpdateFeatureDto {
  name?: string;
  description?: string;
  status?: string;
}

/**
 * Feature list request filters.
 */
export interface FeatureListRequestDto {
  page?: string;
  pageSize?: string;
  search?: string;
  sortBy?: string;
  sortOrder?: string;
  status?: string;
}

/**
 * Feature response shape.
 */
export interface FeatureResponseDto {
  id: string;
  name: string;
  code: string;
  description: string | null;
  status: 'active' | 'inactive';
  order: number;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Feature mutation status response.
 */
export interface FeatureMutationStatusResponseDto {
  success: boolean;
  message: string;
}
