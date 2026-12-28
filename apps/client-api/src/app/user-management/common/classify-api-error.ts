import { HttpException, HttpStatus } from '@nestjs/common';

export type ClassifiedApiError = {
  status: number;
  code: string;
  message: string;
};

const S3_NAMES = new Set([
  'NoSuchKey',
  'NoSuchBucket',
  'NoSuchUpload',
  'InvalidBucketName',
  'PermanentRedirect',
  'InvalidObjectState',
]);

const NETWORK_CODES = new Set([
  'ECONNREFUSED',
  'ECONNRESET',
  'ETIMEDOUT',
  'ENOTFOUND',
  'EAI_AGAIN',
  'EPIPE',
]);

const STATUS_CODE: Record<number, string> = {
  [HttpStatus.BAD_REQUEST]: 'VALIDATION_ERROR',
  [HttpStatus.UNAUTHORIZED]: 'UNAUTHORIZED',
  [HttpStatus.FORBIDDEN]: 'FORBIDDEN',
  [HttpStatus.NOT_FOUND]: 'ENTITY_NOT_FOUND',
  [HttpStatus.CONFLICT]: 'CONFLICT',
  [HttpStatus.UNPROCESSABLE_ENTITY]: 'VALIDATION_ERROR',
  [HttpStatus.TOO_MANY_REQUESTS]: 'RATE_LIMITED',
  [HttpStatus.BAD_GATEWAY]: 'API_GATEWAY_BAD_GATEWAY',
  [HttpStatus.SERVICE_UNAVAILABLE]: 'SERVICE_UNAVAILABLE',
  [HttpStatus.GATEWAY_TIMEOUT]: 'API_GATEWAY_TIMEOUT',
  [HttpStatus.INTERNAL_SERVER_ERROR]: 'INTERNAL_ERROR',
};

const PUBLIC_MESSAGE: Record<string, string> = {
  S3_NOT_CONFIGURED: 'File storage is not configured.',
  S3_NOT_FOUND: 'The file was not found in storage.',
  S3_ACCESS_DENIED: 'File storage denied this request.',
  S3_THROTTLED: 'File storage is busy. Try again shortly.',
  S3_TIMEOUT: 'File storage did not respond in time.',
  S3_ERROR: 'File storage request failed.',
  API_GATEWAY_BAD_GATEWAY: 'API Gateway could not reach the service.',
  API_GATEWAY_TIMEOUT: 'API Gateway timed out waiting for the service.',
  API_GATEWAY_THROTTLED: 'API Gateway rate limit was reached.',
  API_GATEWAY_ERROR: 'API Gateway rejected the request.',
  DATABASE_ERROR: 'The database could not complete this request.',
  NETWORK_ERROR: 'A network call failed before the request finished.',
  AI_UNAVAILABLE: 'The AI service is unavailable.',
  AI_ACCESS_DENIED: 'The AI service denied this request.',
  INTERNAL_ERROR: 'Internal server error',
};

type FailureShape = {
  name: string;
  message: string;
  errno: string;
  status: number | null;
};

/**
 * Turn a Nest or AWS/driver failure into a specific code.
 * HttpException keeps the message the handler wrote. Uncaught failures get a
 * safe sentence; local runs also append the driver message.
 */
export function classifyApiFailure(
  exception: unknown,
  isProd: boolean,
): ClassifiedApiError {
  const shape = readShape(exception);
  if (exception instanceof HttpException) {
    const code = codeForHttp(shape);
    return {
      status: exception.getStatus(),
      code,
      message: shape.message || PUBLIC_MESSAGE[code] || 'Request failed',
    };
  }

  const code = codeForUnknown(shape);
  const status = statusForUnknown(code, shape.status);
  const summary = PUBLIC_MESSAGE[code] ?? 'Internal server error';
  const detail =
    !isProd && shape.message && shape.message !== summary
      ? ` ${shape.message}`.slice(0, 500)
      : '';
  return { status, code, message: `${summary}${detail}`.trim() };
}

function codeForHttp(shape: FailureShape): string {
  return (
    codeForStorage(shape) ??
    codeForAi(shape) ??
    codeForGateway(shape) ??
    STATUS_CODE[shape.status ?? 0] ??
    'INTERNAL_ERROR'
  );
}

function codeForUnknown(shape: FailureShape): string {
  return (
    codeForStorage(shape) ??
    codeForGateway(shape) ??
    codeForDatabase(shape) ??
    codeForNetwork(shape) ??
    codeForAi(shape) ??
    'INTERNAL_ERROR'
  );
}

function codeForStorage(shape: FailureShape): string | null {
  const blob = `${shape.name} ${shape.message}`.toLowerCase();
  if (
    blob.includes('storage_bucket_name') ||
    (blob.includes('not configured') && blob.includes('bucket'))
  ) {
    return 'S3_NOT_CONFIGURED';
  }
  if (S3_NAMES.has(shape.name) || blob.includes('empty s3 object') || blob.includes('nosuchkey')) {
    return 'S3_NOT_FOUND';
  }
  if (shape.name === 'AccessDenied') return 'S3_ACCESS_DENIED';
  if (shape.name === 'SlowDown') return 'S3_THROTTLED';
  if (!looksLikeS3(blob)) return null;
  if (shape.name === 'AccessDenied' || blob.includes('access denied')) return 'S3_ACCESS_DENIED';
  if (shape.name === 'SlowDown' || blob.includes('slow down')) return 'S3_THROTTLED';
  if (blob.includes('timeout')) return 'S3_TIMEOUT';
  return 'S3_ERROR';
}

function codeForGateway(shape: FailureShape): string | null {
  const blob = `${shape.name} ${shape.message}`.toLowerCase();
  const gateway =
    blob.includes('api gateway') ||
    blob.includes('missing authentication token') ||
    blob.includes('authorizer') ||
    blob.includes('limit exceeded') ||
    blob.includes('integration timeout');
  if (!gateway && shape.status !== HttpStatus.BAD_GATEWAY && shape.status !== HttpStatus.GATEWAY_TIMEOUT) {
    return null;
  }
  if (shape.status === HttpStatus.GATEWAY_TIMEOUT || blob.includes('timeout')) {
    return 'API_GATEWAY_TIMEOUT';
  }
  if (blob.includes('limit exceeded') || shape.status === HttpStatus.TOO_MANY_REQUESTS) {
    return 'API_GATEWAY_THROTTLED';
  }
  if (shape.status === HttpStatus.BAD_GATEWAY) return 'API_GATEWAY_BAD_GATEWAY';
  return gateway ? 'API_GATEWAY_ERROR' : null;
}

function codeForAi(shape: FailureShape): string | null {
  const blob = `${shape.name} ${shape.message}`.toLowerCase();
  if (!blob.includes('bedrock') && !blob.includes('ai service')) return null;
  if (shape.name === 'AccessDeniedException' || blob.includes('access denied')) {
    return 'AI_ACCESS_DENIED';
  }
  return 'AI_UNAVAILABLE';
}

function codeForDatabase(shape: FailureShape): string | null {
  const blob = `${shape.name} ${shape.message} ${shape.errno}`.toLowerCase();
  if (shape.name.startsWith('Prisma') || /\bp\d{4}\b/.test(blob)) return 'DATABASE_ERROR';
  if (blob.includes('postgres') || blob.includes(':5432')) return 'DATABASE_ERROR';
  return null;
}

function codeForNetwork(shape: FailureShape): string | null {
  if (NETWORK_CODES.has(shape.errno) || NETWORK_CODES.has(shape.name)) return 'NETWORK_ERROR';
  const blob = shape.message.toLowerCase();
  if (blob.includes('network error') || blob.includes('fetch failed') || blob.includes('failed to fetch')) {
    return 'NETWORK_ERROR';
  }
  return null;
}

function looksLikeS3(blob: string): boolean {
  return blob.includes('s3') || blob.includes('bucket') || blob.includes('storage_bucket');
}

function statusForUnknown(code: string, reported: number | null): number {
  if (code === 'S3_NOT_FOUND') return HttpStatus.NOT_FOUND;
  if (code === 'S3_ACCESS_DENIED' || code === 'AI_ACCESS_DENIED') return HttpStatus.FORBIDDEN;
  if (code === 'S3_THROTTLED' || code === 'API_GATEWAY_THROTTLED') return HttpStatus.TOO_MANY_REQUESTS;
  if (code === 'S3_TIMEOUT' || code === 'API_GATEWAY_TIMEOUT') return HttpStatus.GATEWAY_TIMEOUT;
  if (code === 'API_GATEWAY_BAD_GATEWAY') return HttpStatus.BAD_GATEWAY;
  if (code === 'API_GATEWAY_ERROR' || code === 'S3_ERROR' || code === 'S3_NOT_CONFIGURED') {
    return HttpStatus.SERVICE_UNAVAILABLE;
  }
  if (code === 'NETWORK_ERROR' || code === 'AI_UNAVAILABLE') return HttpStatus.SERVICE_UNAVAILABLE;
  if (code === 'DATABASE_ERROR') return reported && reported >= 500 ? reported : HttpStatus.SERVICE_UNAVAILABLE;
  return reported && reported >= 400 ? reported : HttpStatus.INTERNAL_SERVER_ERROR;
}

function readShape(exception: unknown): FailureShape {
  if (exception instanceof HttpException) {
    return {
      name: exception.name,
      message: httpMessage(exception),
      errno: '',
      status: exception.getStatus(),
    };
  }
  if (!exception || typeof exception !== 'object') {
    return { name: '', message: '', errno: '', status: null };
  }
  const row = exception as {
    name?: unknown;
    message?: unknown;
    code?: unknown;
    $metadata?: { httpStatusCode?: unknown };
  };
  const status = row.$metadata?.httpStatusCode;
  return {
    name: typeof row.name === 'string' ? row.name : '',
    message: typeof row.message === 'string' ? row.message.trim() : '',
    errno: typeof row.code === 'string' ? row.code : '',
    status: typeof status === 'number' ? status : null,
  };
}

function httpMessage(exception: HttpException): string {
  const raw = exception.getResponse();
  if (typeof raw === 'string') return raw.trim();
  const message = (raw as { message?: string | string[] }).message;
  if (Array.isArray(message)) return message.join(', ').trim();
  if (typeof message === 'string') return message.trim();
  return '';
}
