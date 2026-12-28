import { HttpException, HttpStatus } from '@nestjs/common';

/**
 * Domain error codes returned by user-management APIs.
 */
export type ApiErrorCode =
  | 'DEPARTMENT_HAS_USERS'
  | 'ROLE_HAS_USERS'
  | 'MODULE_HAS_PERMISSIONS'
  | 'EMAIL_ALREADY_EXISTS'
  | 'EMPLOYEE_ID_EXISTS'
  | 'INVALID_PERMISSION_CODE'
  | 'CODE_ALREADY_EXISTS'
  | 'SYSTEM_ROLE_PROTECTED'
  | 'DUPLICATE_ASSIGNMENT'
  | 'ENTITY_NOT_FOUND'
  | 'VALIDATION_ERROR'
  | 'FORBIDDEN';

const STATUS: Record<ApiErrorCode, HttpStatus> = {
  DEPARTMENT_HAS_USERS: HttpStatus.CONFLICT,
  ROLE_HAS_USERS: HttpStatus.CONFLICT,
  MODULE_HAS_PERMISSIONS: HttpStatus.CONFLICT,
  EMAIL_ALREADY_EXISTS: HttpStatus.CONFLICT,
  EMPLOYEE_ID_EXISTS: HttpStatus.CONFLICT,
  INVALID_PERMISSION_CODE: HttpStatus.BAD_REQUEST,
  CODE_ALREADY_EXISTS: HttpStatus.CONFLICT,
  SYSTEM_ROLE_PROTECTED: HttpStatus.FORBIDDEN,
  DUPLICATE_ASSIGNMENT: HttpStatus.CONFLICT,
  ENTITY_NOT_FOUND: HttpStatus.NOT_FOUND,
  VALIDATION_ERROR: HttpStatus.BAD_REQUEST,
  FORBIDDEN: HttpStatus.FORBIDDEN,
};

/**
 * HTTP exception wrapper that always exposes a stable `code` and `message`.
 *
 * @param code Domain error code.
 * @param message Human readable error message.
 */
export class ApiError extends HttpException {
  constructor(
    public readonly code: ApiErrorCode,
    message: string,
  ) {
    super({ code, message }, STATUS[code]);
  }
}

/**
 * Generate a short prefixed identifier.
 *
 * @param prefix Entity prefix.
 * @returns Unique id string.
 */
export function newId(prefix: string) {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
}
