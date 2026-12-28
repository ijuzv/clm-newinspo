import {
  CanActivate,
  ExecutionContext,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';

const HEADER = 'x-cron-secret';

/**
 * If CRON_SECRET is set, require matching `x-cron-secret` header.
 * If unset (local), allow with a warning.
 */
@Injectable()
export class CronSecretGuard implements CanActivate {
  private readonly logger = new Logger(CronSecretGuard.name);

  canActivate(context: ExecutionContext): boolean {
    const expected = process.env.CRON_SECRET?.trim();
    const request = context.switchToHttp().getRequest<{
      headers: Record<string, string | string[] | undefined>;
    }>();
    const raw = request.headers[HEADER];
    const provided = (Array.isArray(raw) ? raw[0] : raw)?.trim() ?? '';

    if (!expected) {
      this.logger.warn(
        'CRON_SECRET unset — allowing cron request (local/dev only)',
      );
      return true;
    }

    if (provided !== expected) {
      throw new UnauthorizedException('Invalid cron secret');
    }
    return true;
  }
}
