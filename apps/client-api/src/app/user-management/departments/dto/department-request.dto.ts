/**
 * Request payload for creating a department.
 */
export interface CreateDepartmentDto {
  name: string;
  description?: string;
  status?: string;
}

/**
 * Request payload for updating a department.
 */
export interface UpdateDepartmentDto {
  name?: string;
  description?: string;
  status?: string;
}
