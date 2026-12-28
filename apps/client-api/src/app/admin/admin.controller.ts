import { Controller, Post } from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { AdminService, type FlushClmDataResult } from './admin.service.js';

/**
 * Destructive admin ops.
 *
 * @route POST `/api/admin/flush-clm-data`
 */
@Controller('admin')
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Post('flush-clm-data')
  flushClmData(@Session() session: UserSession): Promise<FlushClmDataResult> {
    return this.admin.flushClmData(session);
  }
}
