/**
 * Response shape for a department resource.
 */
export interface DepartmentResponseDto {
  id: string;
  name: string;
  code: string;
  description: string | null;
  status: 'active' | 'inactive';
  isSystemDepartment: boolean;
  createdAt: Date;
  updatedAt: Date;
  createdByName: string | null;
  updatedByName: string | null;
}

/**
 * Response shape for department mutation status.
 */
export interface DepartmentMutationStatusResponseDto {
  success: boolean;
  message: string;
}
