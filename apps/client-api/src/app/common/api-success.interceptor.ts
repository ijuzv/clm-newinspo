import {
  CallHandler,
  ExecutionContext,
  HttpStatus,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Observable, map } from 'rxjs';

export type ApiSuccessEnvelope<T> = {
  code: number;
  status: 'success';
  data: T;
};

@Injectable()
export class ApiSuccessInterceptor implements NestInterceptor {
  intercept(
    _context: ExecutionContext,
    next: CallHandler,
  ): Observable<ApiSuccessEnvelope<unknown>> {
    return next.handle().pipe(
      map((data) => ({
        code: HttpStatus.OK,
        status: 'success' as const,
        data,
      })),
    );
  }
}
