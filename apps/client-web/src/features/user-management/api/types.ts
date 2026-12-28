export type Paginated<T> = {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
};

export type ListParams = {
  page?: number;
  pageSize?: number;
  search?: string;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
  status?: string;
  departmentId?: string;
  roleId?: string;
  moduleId?: string;
  featureId?: string;
};

export type UserListItem = {
  id: string;
  firstName: string;
  lastName: string;
  name: string;
  employeeId: string;
  email: string;
  phone: string;
  status: string;
  primaryManagerId: string | null;
  secondaryManagerId: string | null;
  createdAt: string;
  updatedAt?: string;
  createdByName?: string | null;
  updatedByName?: string | null;
  departmentNames: string[];
  roleNames: string[];
  assignmentGroups: {
    departmentName: string;
    roleNames: string[];
  }[];
};

export type AssignmentGroup = {
  departmentId: string;
  departmentName: string;
  roles: { id: string; name: string }[];
  effectiveFrom: string;
  effectiveTo: string | null;
};

export type UserDetail = {
  id: string;
  firstName: string;
  lastName: string;
  name: string;
  employeeId: string;
  email: string;
  phone: string;
  status: string;
  primaryManagerId: string | null;
  secondaryManagerId: string | null;
  mustChangePassword: boolean;
  createdAt: string;
  updatedAt: string;
  assignments: AssignmentGroup[];
};

export type UserOption = {
  id: string;
  label: string;
  email: string;
};

export type Department = {
  id: string;
  name: string;
  code: string;
  description: string | null;
  status: string;
  isSystemDepartment: boolean;
  createdAt: string;
  updatedAt: string;
  createdByName?: string | null;
  updatedByName?: string | null;
};

export type RoleListItem = {
  id: string;
  name: string;
  code: string;
  description: string | null;
  status: string;
  isSystem: boolean;
  permissionCount: number;
  createdAt: string;
  updatedAt: string;
  createdByName?: string | null;
  updatedByName?: string | null;
};

export type RoleDetail = RoleListItem & {
  permissionIds: string[];
  allPermissions?: Permission[];
};

export type Feature = {
  id: string;
  name: string;
  code: string;
  description: string | null;
  status: string;
  order?: number;
  createdAt: string;
  updatedAt: string;
};

export type Module = {
  id: string;
  featureId: string | null;
  featureName: string | null;
  name: string;
  code: string;
  description: string | null;
  status: string;
  order?: number;
  createdAt?: string;
  updatedAt?: string;
};

export type Permission = {
  id: string;
  moduleId: string;
  moduleName: string;
  name: string;
  key: string;
  description: string | null;
  status: string;
  order?: number;
};

export type AssignmentInput = {
  departmentId: string;
  roleIds: string[];
  effectiveFrom?: string;
  effectiveTo?: string | null;
};

export type MutationStatusResponse = {
  success: boolean;
  message: string;
};

export type CreateUserMutationResponse = MutationStatusResponse;

export type ImportDepartmentItem = {
  name: string;
  description?: string;
};

export type ImportDepartmentRowResult = {
  row: number;
  name: string;
  description?: string;
  code: string;
  errors: string[];
};

export type ImportDepartmentsValidateResponse = {
  valid: boolean;
  errorCount: number;
  rows: ImportDepartmentRowResult[];
};

export type ImportDepartmentsResult = {
  success: boolean;
  created: number;
  valid: boolean;
  errorCount: number;
  rows: ImportDepartmentRowResult[];
  message?: string;
};

export type ImportUserSheetRow = {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  employeeId?: string;
  departmentCode: string;
  roleCodes: string[];
  primaryManagerEmail?: string;
  secondaryManagerEmail?: string;
};

export type ImportUserRowResult = {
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
};

export type ImportUsersValidateResponse = {
  valid: boolean;
  errorCount: number;
  rows: ImportUserRowResult[];
};

export type ImportUsersResult = {
  success: boolean;
  created: number;
  valid: boolean;
  errorCount: number;
  rows: ImportUserRowResult[];
  message?: string;
};

export type ImportRoleItem = {
  name: string;
  description?: string;
  permissionPreset: string;
};

export type ImportRoleRowResult = {
  row: number;
  name: string;
  description?: string;
  permissionPreset: string;
  permissionPresetCode: string;
  code: string;
  errors: string[];
};

export type ImportRolesValidateResponse = {
  valid: boolean;
  errorCount: number;
  rows: ImportRoleRowResult[];
};

export type ImportRolesResult = {
  success: boolean;
  created: number;
  valid: boolean;
  errorCount: number;
  rows: ImportRoleRowResult[];
  message?: string;
};

export type ApiErrorBody = { code: string; message: string };

export class UserManagementApiError extends Error {
  constructor(
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}
