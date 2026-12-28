import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
} from '@nestjs/common';
import type { Response } from 'express';
import { ApiError } from './api-error.js';
import { classifyApiFailure } from './classify-api-error.js';

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  /**
   * Normalize unknown exceptions to the API error envelope.
   *
   * @param exception Captured exception.
   * @param host Nest execution context.
   * @returns Writes JSON response to HTTP context.
   */
  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();

    if (exception instanceof ApiError) {
      const body = exception.getResponse() as { code: string; message: string };
      res.status(exception.getStatus()).json(body);
      return;
    }

    if (!(exception instanceof HttpException)) {
      console.error('[ApiExceptionFilter]', exception);
    }
    const isProd = process.env.NODE_ENV === 'production';
    const classified = classifyApiFailure(exception, isProd);
    res.status(classified.status).json({
      code: classified.code,
      message: classified.message,
    });
  }
}
