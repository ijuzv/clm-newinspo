import { HttpException, HttpStatus } from '@nestjs/common';

export type ApiErrorCode =
  | 'ROLE_HAS_USERS'
  | 'EMAIL_ALREADY_EXISTS'
  | 'CODE_ALREADY_EXISTS'
  | 'SYSTEM_ROLE_PROTECTED'
  | 'ENTITY_NOT_FOUND'
  | 'VALIDATION_ERROR'
  | 'FORBIDDEN';

const STATUS: Record<ApiErrorCode, HttpStatus> = {
  ROLE_HAS_USERS: HttpStatus.CONFLICT,
  EMAIL_ALREADY_EXISTS: HttpStatus.CONFLICT,
  CODE_ALREADY_EXISTS: HttpStatus.CONFLICT,
  SYSTEM_ROLE_PROTECTED: HttpStatus.FORBIDDEN,
  ENTITY_NOT_FOUND: HttpStatus.NOT_FOUND,
  VALIDATION_ERROR: HttpStatus.BAD_REQUEST,
  FORBIDDEN: HttpStatus.FORBIDDEN,
};

export class ApiError extends HttpException {
  constructor(
    public readonly code: ApiErrorCode,
    message: string,
  ) {
    super({ code, message }, STATUS[code]);
  }
}

export function newId(prefix: string) {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
}
