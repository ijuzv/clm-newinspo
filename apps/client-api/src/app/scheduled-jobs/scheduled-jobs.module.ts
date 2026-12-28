import { Global, Module } from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import { ScheduledJobsService } from './scheduled-jobs.service.js';

@Global()
@Module({
  providers: [ScheduledJobsService, PrismaService],
  exports: [ScheduledJobsService],
})
export class ScheduledJobsModule {}
