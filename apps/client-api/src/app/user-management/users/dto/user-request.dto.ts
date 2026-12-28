import type { AssignmentInput } from '../../common/assignments.js';

/**
 * Request payload for creating a user.
 */
export interface CreateUserDto {
  firstName: string;
  lastName: string;
  /** Optional; empty/omitted stored as null. Must be unique when set. */
  employeeId?: string | null;
  email: string;
  phone: string;
  /** Ignored on create — new users are always active. */
  status?: string;
  primaryManagerId?: string | null;
  secondaryManagerId?: string | null;
  assignments?: AssignmentInput[];
}

/**
 * Request payload for updating a user.
 * Email is immutable after create — omit from updates; API rejects changes.
 */
export interface UpdateUserDto {
  firstName?: string;
  lastName?: string;
  employeeId?: string | null;
  /** @deprecated Ignored; email cannot be changed after create. */
  email?: string;
  phone?: string;
  status?: string;
  primaryManagerId?: string | null;
  secondaryManagerId?: string | null;
  assignments?: AssignmentInput[];
}
