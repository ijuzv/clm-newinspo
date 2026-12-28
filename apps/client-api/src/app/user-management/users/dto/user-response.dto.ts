import type { AssignmentGroup } from '../../common/assignments.js';

/**
 * User list item response.
 */
export interface UserListItemResponseDto {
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
  createdAt: Date;
  updatedAt: Date;
  createdByName: string | null;
  updatedByName: string | null;
  departmentNames: string[];
  roleNames: string[];
  assignmentGroups: {
    departmentName: string;
    roleNames: string[];
  }[];
}

/**
 * User detail response.
 */
export interface UserDetailResponseDto {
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
  createdAt: Date;
  updatedAt: Date;
  assignments: AssignmentGroup[];
}

/**
 * Lightweight option for manager dropdowns.
 */
export interface UserOptionResponseDto {
  id: string;
  label: string;
  email: string;
}

/**
 * User mutation status.
 */
export interface UserMutationStatusResponseDto {
  success: boolean;
  message: string;
}

/**
 * Create user response.
 */
export type CreateUserResponseDto = UserMutationStatusResponseDto;
